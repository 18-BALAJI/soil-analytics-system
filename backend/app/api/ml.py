from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from backend.app.core.auth_dependencies import CurrentUser
from backend.app.core.database import SessionLocal
from backend.app.models import SoilImage, SoilRecord
from backend.app.services.ml import (
    explain_npk_prediction,
    get_cnn_status,
    get_fertility_status,
    get_foliar_cnn_status,
    get_ml_status,
    get_regression_status,
    get_threshold_reference,
    predict_npk_deficiency,
    predict_npk_regression,
    predict_soil_fertility,
    run_multimodal_fusion,
)
from backend.app.services.storage import get_storage_status, resolve_storage_path

router = APIRouter(prefix="/api/ml", tags=["Machine Learning"])


def _get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


class OptionalCovariatesMixin(BaseModel):
    awc: float | None = Field(default=None, ge=0, le=1)
    clay: float | None = Field(default=None, ge=0, le=100)
    silt: float | None = Field(default=None, ge=0, le=100)
    sand: float | None = Field(default=None, ge=0, le=100)
    coarse: float | None = Field(default=None, ge=0, le=100)
    bulk_density: float | None = Field(default=None, ge=0.05, le=2.65)
    caco3: float | None = Field(default=None, ge=0, le=1000)
    elevation: float | None = Field(default=None, ge=-400, le=6000)
    tmean_y: float | None = Field(default=None, ge=-30, le=45)
    ptot_y: float | None = Field(default=None, ge=0, le=12000)


class NpkRegressionRequest(OptionalCovariatesMixin):
    ph: float = Field(ge=0, le=14)
    organic_matter: float = Field(ge=0, le=100)
    moisture: float | None = Field(default=None, ge=0, le=100)


class NutrientPredictionRequest(OptionalCovariatesMixin):
    nitrogen: float = Field(ge=0, le=2000)
    phosphorus: float = Field(ge=0, le=2000)
    potassium: float = Field(ge=0, le=2000)
    ph: float = Field(ge=0, le=14)
    organic_matter: float = Field(ge=0, le=100)
    moisture: float = Field(ge=0, le=100)


class MultimodalFusionRequest(NutrientPredictionRequest):
    image_id: int | None = Field(default=None, ge=1)


@router.get("/status")
def ml_model_status():
    """Report availability, version, and metadata of trained ML & CNN models."""
    status_payload = get_ml_status()
    status_payload["soil_fertility_classifier"] = get_fertility_status()
    status_payload["npk_regression"] = get_regression_status()
    status_payload["threshold_reference"] = get_threshold_reference()
    status_payload["cnn_soil_classifier"] = get_cnn_status()
    status_payload["foliar_npk_classifier"] = get_foliar_cnn_status()
    status_payload["storage"] = get_storage_status()
    return status_payload


@router.post("/npk/predict-concentration")
def predict_npk_concentration_endpoint(payload: NpkRegressionRequest):
    """Estimate individual N, P, K concentrations strictly from non-NPK soil & climate covariates (Path B + Path C)."""
    try:
        return predict_npk_regression(payload.model_dump())
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


@router.post("/fertility/predict")
def predict_fertility_grade(payload: NutrientPredictionRequest):
    """Predict laboratory soil fertility grade (Low / Medium / High Fertility) via HistGradientBoostingClassifier."""
    try:
        return predict_soil_fertility(payload.model_dump())
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


@router.post("/nutrient-deficiency/predict")
def predict_nutrient_deficiency(payload: NutrientPredictionRequest):
    """Predict N/P/K deficiency classifications using trained gradient-boosted models.

    Gracefully returns `available=False` and `NOT_TRAINED: INSUFFICIENT_VALIDATED_LABELS`
    when no trained model artifact exists, without mixing in rule-based heuristics.
    """
    try:
        npk_res = predict_npk_deficiency(payload.model_dump())
        npk_res["soil_fertility_prediction"] = predict_soil_fertility(payload.model_dump())
        return npk_res
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


@router.post("/explain")
def explain_nutrient_deficiency(payload: NutrientPredictionRequest):
    """Return global feature importances and local perturbation attributions when trained."""
    try:
        return explain_npk_prediction(payload.model_dump())
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


@router.post("/fusion/predict")
def predict_multimodal_fusion(
    payload: MultimodalFusionRequest,
    user: CurrentUser,
    db: Session = Depends(_get_db),
):
    """Run multimodal diagnostic fusion combining structured NPK data, rule-based SHI, CV visuals, and CNN grading."""
    image_path = None
    if payload.image_id is not None:
        image = db.get(SoilImage, payload.image_id)
        roles = {role.name for role in user.roles}
        owns_record = bool(
            image
            and image.soil_id
            and db.query(SoilRecord.id).filter(SoilRecord.id == image.soil_id, SoilRecord.owner_id == user.id).first()
        )
        if not image or (not roles.intersection({"ADMIN", "AGRONOMIST"}) and image.owner_id != user.id and not owns_record):
            raise HTTPException(status_code=404, detail="Soil image not found.")
        resolved = resolve_storage_path(image.image_path)
        if not resolved or not resolved.is_file():
            resolved = resolve_storage_path(image.processed_image_path)
        if not resolved or not resolved.is_file():
            raise HTTPException(status_code=404, detail="Soil image file not found on disk.")
        image_path = resolved

    features = payload.model_dump(exclude={"image_id"})
    return run_multimodal_fusion(features, image_path=image_path)
