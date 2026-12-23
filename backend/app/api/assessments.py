"""Combined Soil Assessment API.

Orchestrates soil record persistence, optional image preprocessing/segmentation,
OpenCV visual analysis, rule-based advisory, and ML NPK status inference without
mixing rule-based scores with ML probabilities.
"""

from __future__ import annotations

import base64
import tempfile
from pathlib import Path
from uuid import uuid4

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status
from pydantic import ValidationError
from sqlalchemy import func
from sqlalchemy.orm import Session

from backend.app.api.soil_images import (
    CORRECTED_DIR,
    MASKS_DIR,
    PROCESSED_DIR,
    SEGMENTED_DIR,
    UPLOAD_DIR,
    to_response as image_to_response,
)
from backend.app.core.config import settings
from backend.app.core.database import SessionLocal
from backend.app.models import SoilField, SoilImage, SoilRecord
from backend.app.schemas.soil_record import SoilRecordCreate, SoilRecordResponse
from backend.app.services.image_processing import (
    analyze_soil_visuals,
    preprocess_soil_image,
    validate_soil_image,
)
from backend.app.services.ml import (
    predict_and_gradcam_foliar_cnn,
    predict_and_gradcam_soil_cnn,
    run_multimodal_fusion,
)
from backend.app.services.soil_advisory import evaluate_soil_health
from backend.app.services.storage import (
    mirror_to_cloud_if_configured,
    path_to_storage_key,
    persist_soil_image_blobs,
    resolve_storage_path,
    restore_soil_image_blob,
)
from backend.app.core.auth_dependencies import CurrentUser, get_current_user

router = APIRouter(prefix="/api/assessments", tags=["Combined Soil Assessments"], dependencies=[Depends(get_current_user)])


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


@router.post("/full", status_code=status.HTTP_201_CREATED)
def create_full_soil_assessment(
    user: CurrentUser,
    sample_code: str = Form(...),
    farm_field: str | None = Form(default=None),
    field_id: int | None = Form(default=None),
    nitrogen: float = Form(...),
    phosphorus: float = Form(...),
    potassium: float = Form(...),
    ph: float = Form(...),
    organic_matter: float = Form(...),
    moisture: float = Form(...),
    file: UploadFile | None = File(default=None),
    db: Session = Depends(get_db),
):
    """Create a soil record, optionally process an attached soil image, and return separated rule-based & ML results."""
    resolved_farm_field = farm_field.strip() if farm_field and farm_field.strip() else None
    linked_field = None
    if field_id is not None:
        linked_field = db.get(SoilField, field_id)
        roles = {role.name for role in user.roles}
        if not linked_field or (not roles.intersection({"ADMIN", "AGRONOMIST"}) and linked_field.owner_id != user.id):
            raise HTTPException(status_code=404, detail="Linked field not found")
        if not resolved_farm_field:
            resolved_farm_field = linked_field.field_name

    try:
        validated_record = SoilRecordCreate(
            sample_code=sample_code,
            farm_field=resolved_farm_field,
            field_id=field_id,
            nitrogen=nitrogen,
            phosphorus=phosphorus,
            potassium=potassium,
            ph=ph,
            organic_matter=organic_matter,
            moisture=moisture,
        )
    except ValidationError as exc:
        raise HTTPException(status_code=422, detail=exc.errors()) from exc

    existing = (
        db.query(SoilRecord)
        .filter(func.upper(func.trim(SoilRecord.sample_code)) == validated_record.sample_code)
        .first()
    )
    if existing:
        raise HTTPException(status_code=409, detail="Sample code already exists")

    # Pre-validate image payload BEFORE mutating DB so invalid images leave no orphaned records
    validated_image = None
    image_format = None
    image_bytes = None
    if file is not None and file.filename:
        if file.content_type not in {"image/jpeg", "image/png", "application/octet-stream"}:
            raise HTTPException(status_code=415, detail="Only JPEG and PNG images are supported.")
        image_bytes = file.file.read()
        max_size = settings.MAX_UPLOAD_SIZE_MB * 1024 * 1024
        try:
            validated_image, image_format = validate_soil_image(image_bytes, max_size)
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc

    new_record = SoilRecord(**validated_record.model_dump(), owner_id=user.id)
    created_paths: list[Path] = []
    stored_image: SoilImage | None = None
    visual_analysis = None

    try:
        db.add(new_record)
        db.flush()  # Obtain new_record.id before committing

        if validated_image is not None and image_bytes is not None and image_format is not None:
            for directory in (UPLOAD_DIR, PROCESSED_DIR, CORRECTED_DIR, SEGMENTED_DIR, MASKS_DIR):
                directory.mkdir(parents=True, exist_ok=True)

            stem = uuid4().hex
            unique_name = f"{stem}{'.jpg' if image_format == 'JPEG' else '.png'}"
            original_path = UPLOAD_DIR / unique_name
            processed_path = PROCESSED_DIR / f"processed_{stem}.png"
            corrected_path = CORRECTED_DIR / f"corrected_{stem}.png"
            segmented_path = SEGMENTED_DIR / f"segmented_{stem}.png"
            mask_path = MASKS_DIR / f"mask_{stem}.png"
            created_paths = [
                original_path,
                processed_path,
                corrected_path,
                segmented_path,
                mask_path,
            ]

            original_path.write_bytes(image_bytes)
            prep_result = preprocess_soil_image(
                validated_image,
                processed_path,
                corrected_path=corrected_path,
                segmented_path=segmented_path,
                mask_path=mask_path,
            )

            stored_image = SoilImage(
                soil_id=new_record.id,
                owner_id=user.id,
                original_filename=Path(file.filename or "upload").name,
                image_name=unique_name,
                image_path=path_to_storage_key(original_path),
                processed_image_path=path_to_storage_key(processed_path),
                width=validated_image.width,
                height=validated_image.height,
                processing_status=prep_result["processing_status"],
            )
            db.add(stored_image)
            db.flush()
            persist_soil_image_blobs(
                db,
                stored_image.image_id,
                {
                    "original": original_path,
                    "processed": processed_path,
                    "corrected": corrected_path,
                    "segmented": segmented_path,
                    "mask": mask_path,
                },
            )
            visual_analysis = analyze_soil_visuals(original_path)

        db.commit()
        db.refresh(new_record)
        if stored_image is not None:
            db.refresh(stored_image)
            mirror_to_cloud_if_configured(original_path, stored_image.image_path)
            mirror_to_cloud_if_configured(processed_path, stored_image.processed_image_path)
    except HTTPException:
        db.rollback()
        for path in created_paths:
            path.unlink(missing_ok=True)
        raise
    except Exception as exc:
        db.rollback()
        for path in created_paths:
            path.unlink(missing_ok=True)
        raise HTTPException(
            status_code=500,
            detail="Failed to save full soil assessment.",
        ) from exc

    features = {
        "nitrogen": new_record.nitrogen,
        "phosphorus": new_record.phosphorus,
        "potassium": new_record.potassium,
        "ph": new_record.ph,
        "organic_matter": new_record.organic_matter,
        "moisture": new_record.moisture,
    }
    image_file_for_fusion = resolve_storage_path(stored_image.image_path) if stored_image is not None else None
    fusion = run_multimodal_fusion(features, image_path=image_file_for_fusion)

    return {
        "record": SoilRecordResponse.model_validate(new_record).model_dump(),
        "image": image_to_response(stored_image) if stored_image is not None else None,
        "visual_analysis": visual_analysis if visual_analysis is not None else fusion["visual_analysis"],
        "rule_based_advisory": fusion["rule_based_advisory"],
        "ml_npk_prediction": fusion["ml_npk_prediction"],
        "npk_regression": fusion.get("npk_regression"),
        "ml_soil_fertility": fusion["ml_soil_fertility"],
        "cnn_soil_classification": fusion["cnn_soil_classification"],
        "foliar_npk_classification": fusion["foliar_npk_classification"],
        "cross_modal_notes": fusion["cross_modal_notes"],
        "fusion_mode": fusion["fusion_mode"],
        "fusion_method": fusion["fusion_method"],
        "method_attribution": fusion["method_attribution"],
    }


@router.post("/image-screen")
def screen_soil_image_only(
    user: CurrentUser,
    file: UploadFile = File(...),
    target: str = Form("soil"),
):
    """Run image-only screening (soil physical grading OR foliar NPK deficiency CNN + Grad-CAM)."""
    void_user = user.id
    _ = void_user
    normalized_target = target.strip().lower()
    if normalized_target not in {"soil", "foliar"}:
        raise HTTPException(status_code=422, detail="target must be 'soil' or 'foliar'.")
    if not file or not file.filename:
        raise HTTPException(status_code=400, detail="Soil or crop leaf image file is required.")
    if file.content_type not in {"image/jpeg", "image/png", "application/octet-stream"}:
        raise HTTPException(status_code=415, detail="Only JPEG and PNG images are supported.")

    image_bytes = file.file.read()
    max_size = settings.MAX_UPLOAD_SIZE_MB * 1024 * 1024
    try:
        validated_image, image_format = validate_soil_image(image_bytes, max_size)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    with tempfile.TemporaryDirectory() as tmpdir:
        tmp = Path(tmpdir)
        ext = ".jpg" if image_format == "JPEG" else ".png"
        orig_path = tmp / f"orig{ext}"
        orig_path.write_bytes(image_bytes)

        def _b64_png(png_data: bytes | None) -> str | None:
            if not png_data:
                return None
            return "data:image/png;base64," + base64.b64encode(png_data).decode("ascii")

        visual_analysis = analyze_soil_visuals(orig_path)

        if normalized_target == "foliar":
            both = predict_and_gradcam_foliar_cnn(orig_path)
            foliar_result = both["prediction"]
            gradcam_result = both["gradcam"]
            return {
                "mode": "image_only_screening",
                "target": "foliar",
                "original_filename": Path(file.filename).name,
                "width": validated_image.width,
                "height": validated_image.height,
                "preprocessing": {
                    "segmentation_status": "skipped_natural_leaf_color_preserved",
                },
                "visual_analysis": visual_analysis,
                "cnn_soil_classification": None,
                "foliar_npk_classification": foliar_result,
                "previews": {
                    "corrected_data_url": None,
                    "segmented_data_url": None,
                    "gradcam_data_url": _b64_png(gradcam_result.get("png_bytes")),
                },
                "scientific_note": (
                    "Foliar NPK CNN inspects natural leaf chlorosis (N), anthocyanin purpling (P), "
                    "and marginal scorching (K) without Gray-World white balancing. Confirm exact "
                    "soil nutrient quantities (mg/kg) with a Soil Health Card or lab test before heavy dosing."
                ),
            }

        proc_path = tmp / "processed.png"
        corr_path = tmp / "corrected.png"
        seg_path = tmp / "segmented.png"
        mask_path = tmp / "mask.png"

        prep = preprocess_soil_image(
            validated_image,
            proc_path,
            corrected_path=corr_path,
            segmented_path=seg_path,
            mask_path=mask_path,
        )
        both = predict_and_gradcam_soil_cnn(orig_path)
        cnn_result = both["prediction"]
        gradcam_result = both["gradcam"]

        return {
            "mode": "image_only_screening",
            "target": "soil",
            "original_filename": Path(file.filename).name,
            "width": validated_image.width,
            "height": validated_image.height,
            "preprocessing": prep,
            "visual_analysis": visual_analysis,
            "cnn_soil_classification": cnn_result,
            "foliar_npk_classification": None,
            "previews": {
                "corrected_data_url": _b64_png(corr_path.read_bytes() if corr_path.is_file() else None),
                "segmented_data_url": _b64_png(seg_path.read_bytes() if seg_path.is_file() else None),
                "gradcam_data_url": _b64_png(gradcam_result.get("png_bytes")),
            },
            "scientific_note": (
                "Visual screening measures physical particle-size grading (ResNet-18 CNN), "
                "surface roughness, and humus darkness indicators. Exact N/P/K (mg/kg) and pH "
                "require a Soil Health Card or laboratory probe measurement."
            ),
        }


@router.get("/{record_id}")
def get_full_soil_assessment(record_id: int, user: CurrentUser, db: Session = Depends(get_db)):
    """Retrieve a saved soil record with linked images, CV analysis, rule-based advisory, and ML status/prediction."""
    record = db.get(SoilRecord, record_id)
    roles = {role.name for role in user.roles}
    if not record or (not roles.intersection({"ADMIN", "AGRONOMIST"}) and record.owner_id != user.id):
        raise HTTPException(status_code=404, detail="Soil record not found")

    images = (
        db.query(SoilImage)
        .filter(SoilImage.soil_id == record_id)
        .order_by(SoilImage.uploaded_at.desc(), SoilImage.image_id.desc())
        .all()
    )

    latest_path = None
    if images:
        candidate = resolve_storage_path(images[0].image_path)
        if candidate is not None and not candidate.is_file():
            candidate = restore_soil_image_blob(db, images[0].image_id, "original", candidate)
        if not candidate or not candidate.is_file():
            proc_cand = resolve_storage_path(images[0].processed_image_path)
            if proc_cand is not None and not proc_cand.is_file():
                proc_cand = restore_soil_image_blob(db, images[0].image_id, "processed", proc_cand)
            candidate = proc_cand
        if candidate and candidate.is_file():
            latest_path = candidate

    features = {
        "nitrogen": record.nitrogen,
        "phosphorus": record.phosphorus,
        "potassium": record.potassium,
        "ph": record.ph,
        "organic_matter": record.organic_matter,
        "moisture": record.moisture,
    }
    fusion = run_multimodal_fusion(features, image_path=latest_path)

    return {
        "record": SoilRecordResponse.model_validate(record).model_dump(),
        "images": [image_to_response(img) for img in images],
        "visual_analysis": fusion["visual_analysis"],
        "rule_based_advisory": fusion["rule_based_advisory"],
        "ml_npk_prediction": fusion["ml_npk_prediction"],
        "npk_regression": fusion.get("npk_regression"),
        "ml_soil_fertility": fusion["ml_soil_fertility"],
        "cnn_soil_classification": fusion["cnn_soil_classification"],
        "foliar_npk_classification": fusion["foliar_npk_classification"],
        "cross_modal_notes": fusion["cross_modal_notes"],
        "fusion_mode": fusion["fusion_mode"],
        "fusion_method": fusion["fusion_method"],
        "method_attribution": fusion["method_attribution"],
    }
