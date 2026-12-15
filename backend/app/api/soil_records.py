import csv
import io
from datetime import datetime
from fastapi import APIRouter, Depends, HTTPException, Query, status
from fastapi.responses import Response
from sqlalchemy import func, or_
from sqlalchemy.orm import Session

from backend.app.core.database import SessionLocal
from backend.app.models import SoilField, SoilImage, SoilRecord
from backend.app.schemas.soil_record import (
    SoilRecordCreate,
    SoilRecordUpdate,
    SoilRecordResponse,
)
from backend.app.services.image_processing import analyze_soil_visuals
from backend.app.services.ml import (
    explain_soil_fertility,
    predict_npk_deficiency,
    predict_soil_cnn,
    predict_soil_fertility,
)
from backend.app.services.reporting import generate_soil_health_pdf
from backend.app.services.soil_advisory import (
    analyze_soil_degradation_trends,
    evaluate_soil_health,
)
from backend.app.services.storage import resolve_storage_path
from backend.app.core.auth_dependencies import CurrentUser, get_current_user

router = APIRouter(prefix="/api/soil-records", tags=["Soil Records"], dependencies=[Depends(get_current_user)])


def _can_see_all(user) -> bool:
    return bool({role.name for role in user.roles}.intersection({"ADMIN", "AGRONOMIST"}))


def _get_visible_record(db: Session, record_id: int, user):
    record = db.get(SoilRecord, record_id)
    if not record or (not _can_see_all(user) and record.owner_id != user.id):
        raise HTTPException(status_code=404, detail="Soil record not found")
    return record


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


@router.get("/summary")
def get_soil_summary(user: CurrentUser, db: Session = Depends(get_db)):
    base = db.query(SoilRecord)
    if not _can_see_all(user):
        base = base.filter(SoilRecord.owner_id == user.id)
    count, average_ph, average_n, average_p, average_k = base.with_entities(
        func.count(SoilRecord.id),
        func.avg(SoilRecord.ph),
        func.avg(SoilRecord.nitrogen),
        func.avg(SoilRecord.phosphorus),
        func.avg(SoilRecord.potassium),
    ).one()
    if not count:
        return {
            "total_records": 0,
            "average_ph": None,
            "average_nitrogen": None,
            "average_phosphorus": None,
            "average_potassium": None,
            "average_organic_matter": None,
            "average_moisture": None,
            "recent": [],
        }

    avg_om = base.with_entities(func.avg(SoilRecord.organic_matter)).scalar()
    avg_moisture = base.with_entities(func.avg(SoilRecord.moisture)).scalar()

    recent = (
        base
        .order_by(SoilRecord.created_at.desc(), SoilRecord.id.desc())
        .limit(5)
        .all()
    )
    return {
        "total_records": count,
        "average_ph": round(average_ph, 2) if average_ph is not None else None,
        "average_nitrogen": round(average_n, 1) if average_n is not None else None,
        "average_phosphorus": round(average_p, 1) if average_p is not None else None,
        "average_potassium": round(average_k, 1) if average_k is not None else None,
        "average_organic_matter": round(avg_om, 2) if avg_om is not None else None,
        "average_moisture": round(avg_moisture, 1) if avg_moisture is not None else None,
        "recent": [
            SoilRecordResponse.model_validate(r).model_dump()
            for r in recent
        ],
    }


@router.get("/export/csv")
def export_soil_records_csv(user: CurrentUser, db: Session = Depends(get_db)):
    """Export all soil records as a downloadable CSV."""
    query = db.query(SoilRecord)
    if not _can_see_all(user):
        query = query.filter(SoilRecord.owner_id == user.id)
    records = query.order_by(SoilRecord.created_at.desc(), SoilRecord.id.desc()).all()
    output = io.StringIO()
    writer = csv.writer(output)
    writer.writerow([
        "Record ID",
        "Sample Code",
        "Farm / Field",
        "Nitrogen (mg/kg)",
        "Phosphorus (mg/kg)",
        "Potassium (mg/kg)",
        "pH",
        "Organic Matter (%)",
        "Moisture (%)",
        "Created At (UTC)",
    ])
    for r in records:
        writer.writerow([
            r.id,
            r.sample_code,
            r.farm_field or "",
            r.nitrogen,
            r.phosphorus,
            r.potassium,
            r.ph,
            r.organic_matter,
            r.moisture,
            r.created_at.isoformat() if r.created_at else "",
        ])

    csv_data = output.getvalue()
    filename = f"soil_records_export_{datetime.now().strftime('%Y%m%d_%H%M%S')}.csv"
    return Response(
        content=csv_data,
        media_type="text/csv",
        headers={"Content-Disposition": f"attachment; filename={filename}"},
    )


@router.post("/evaluate")
def evaluate_soil_data(record: SoilRecordCreate, user: CurrentUser):
    """Directly evaluate soil parameters without requiring database persistence."""
    advisory = evaluate_soil_health(
        nitrogen=record.nitrogen,
        phosphorus=record.phosphorus,
        potassium=record.potassium,
        ph=record.ph,
        organic_matter=record.organic_matter,
        moisture=record.moisture,
    )
    return {
        "sample_code": record.sample_code,
        "farm_field": record.farm_field,
        **advisory,
    }


@router.get("/trends")
def get_soil_degradation_trends(
    user: CurrentUser,
    farm_field: str | None = Query(default=None, description="Optional farm/field filter"),
    db: Session = Depends(get_db),
):
    """Compute multi-sample degradation slopes, projections, and Degradation Risk Index."""
    query = db.query(SoilRecord)
    if not _can_see_all(user):
        query = query.filter(SoilRecord.owner_id == user.id)
    records = query.order_by(SoilRecord.created_at.asc(), SoilRecord.id.asc()).all()
    return analyze_soil_degradation_trends(records, farm_field=farm_field)


@router.get("/{record_id}/report.pdf")
def download_soil_record_pdf_report(
    record_id: int,
    user: CurrentUser,
    db: Session = Depends(get_db),
):
    """Generate and download an A4 PDF Soil Health & Crop Advisory Report."""
    record = _get_visible_record(db, record_id, user)
    advisory = evaluate_soil_health(
        nitrogen=record.nitrogen,
        phosphorus=record.phosphorus,
        potassium=record.potassium,
        ph=record.ph,
        organic_matter=record.organic_matter,
        moisture=record.moisture,
    )
    features = {
        "nitrogen": record.nitrogen,
        "phosphorus": record.phosphorus,
        "potassium": record.potassium,
        "ph": record.ph,
        "organic_matter": record.organic_matter,
        "moisture": record.moisture,
    }
    ml_pred = predict_npk_deficiency(features)
    soil_fertility = predict_soil_fertility(features)
    fertility_shap = explain_soil_fertility(features)

    visual_analysis = None
    cnn_classification = None
    latest_img = (
        db.query(SoilImage)
        .filter(SoilImage.soil_id == record.id)
        .order_by(SoilImage.uploaded_at.desc(), SoilImage.image_id.desc())
        .first()
    )
    if latest_img:
        path = resolve_storage_path(latest_img.image_path) or resolve_storage_path(latest_img.processed_image_path)
        if path and path.is_file():
            try:
                visual_analysis = analyze_soil_visuals(path)
                cnn_classification = predict_soil_cnn(path)
            except Exception:
                visual_analysis = None

    pdf_bytes = generate_soil_health_pdf(
        record=SoilRecordResponse.model_validate(record).model_dump(),
        advisory=advisory,
        ml_prediction=ml_pred,
        visual_analysis=visual_analysis,
        soil_fertility=soil_fertility,
        fertility_shap=fertility_shap,
        cnn_classification=cnn_classification,
    )
    safe_code = "".join(ch for ch in record.sample_code if ch.isalnum() or ch in ("-", "_")) or f"record_{record.id}"
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": f"attachment; filename=SoilSense_Report_{safe_code}.pdf"},
    )


@router.get("/{record_id}/advisory")
def get_soil_record_advisory(record_id: int, user: CurrentUser, db: Session = Depends(get_db)):
    """Get agronomic evaluation, health index, and crop recommendations for a saved record."""
    record = _get_visible_record(db, record_id, user)

    advisory = evaluate_soil_health(
        nitrogen=record.nitrogen,
        phosphorus=record.phosphorus,
        potassium=record.potassium,
        ph=record.ph,
        organic_matter=record.organic_matter,
        moisture=record.moisture,
    )
    return {
        "record_id": record.id,
        "sample_code": record.sample_code,
        "farm_field": record.farm_field,
        "created_at": record.created_at,
        **advisory,
    }


@router.post(
    "/",
    response_model=SoilRecordResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_soil_record(
    record: SoilRecordCreate,
    user: CurrentUser,
    db: Session = Depends(get_db),
):
    existing = db.query(SoilRecord).filter(
        func.upper(func.trim(SoilRecord.sample_code)) == record.sample_code
    ).first()

    if existing:
        raise HTTPException(
            status_code=409,
            detail="Sample code already exists",
        )

    payload = record.model_dump()
    if payload.get("field_id") is not None:
        field_obj = db.get(SoilField, payload["field_id"])
        if not field_obj or (not _can_see_all(user) and field_obj.owner_id != user.id):
            raise HTTPException(status_code=404, detail="Linked field not found")
        if not payload.get("farm_field"):
            payload["farm_field"] = field_obj.field_name

    new_record = SoilRecord(**payload, owner_id=user.id)

    db.add(new_record)
    try:
        db.commit()
    except Exception as exc:
        db.rollback()
        raise HTTPException(status_code=500, detail="Failed to save soil record.") from exc
    db.refresh(new_record)

    return new_record


@router.get("/", response_model=list[SoilRecordResponse])
def get_soil_records(
    user: CurrentUser,
    search: str | None = Query(default=None, description="Search sample code or farm/field"),
    limit: int = Query(default=100, ge=1, le=500),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
):
    query = db.query(SoilRecord)
    if not _can_see_all(user):
        query = query.filter(SoilRecord.owner_id == user.id)
    if search and search.strip():
        term = f"%{search.strip().upper()}%"
        query = query.filter(
            or_(
                func.upper(SoilRecord.sample_code).like(term),
                func.upper(SoilRecord.farm_field).like(term),
            )
        )
    return (
        query.order_by(SoilRecord.created_at.desc(), SoilRecord.id.desc())
        .offset(offset)
        .limit(limit)
        .all()
    )


@router.get("/{record_id}", response_model=SoilRecordResponse)
def get_soil_record(record_id: int, user: CurrentUser, db: Session = Depends(get_db)):
    return _get_visible_record(db, record_id, user)


@router.patch("/{record_id}", response_model=SoilRecordResponse)
def update_soil_record(
    record_id: int,
    user: CurrentUser,
    updates: SoilRecordUpdate,
    db: Session = Depends(get_db),
):
    record = _get_visible_record(db, record_id, user)

    changes = updates.model_dump(exclude_unset=True)
    if "field_id" in changes and changes["field_id"] is not None:
        field_obj = db.get(SoilField, changes["field_id"])
        if not field_obj or (not _can_see_all(user) and field_obj.owner_id != user.id):
            raise HTTPException(status_code=404, detail="Linked field not found")
        if not changes.get("farm_field") and not record.farm_field:
            changes["farm_field"] = field_obj.field_name
    if "sample_code" in changes and changes["sample_code"] is not None:
        duplicate = (
            db.query(SoilRecord)
            .filter(
                func.upper(func.trim(SoilRecord.sample_code)) == changes["sample_code"],
                SoilRecord.id != record_id,
            )
            .first()
        )
        if duplicate:
            raise HTTPException(status_code=409, detail="Sample code already exists")

    for field, value in changes.items():
        setattr(record, field, value)

    try:
        db.commit()
    except Exception as exc:
        db.rollback()
        raise HTTPException(status_code=500, detail="Failed to update soil record.") from exc
    db.refresh(record)

    return record


@router.delete("/{record_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_soil_record(record_id: int, user: CurrentUser, db: Session = Depends(get_db)):
    record = _get_visible_record(db, record_id, user)

    db.delete(record)
    try:
        db.commit()
    except Exception as exc:
        db.rollback()
        raise HTTPException(status_code=500, detail="Failed to delete soil record.") from exc

    return None
