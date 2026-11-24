import csv
import io
from datetime import datetime
from fastapi import APIRouter, Depends, HTTPException, Query, status
from fastapi.responses import Response
from sqlalchemy import func, or_
from sqlalchemy.orm import Session

from backend.app.core.database import SessionLocal
from backend.app.models import SoilRecord
from backend.app.schemas.soil_record import (
    SoilRecordCreate,
    SoilRecordUpdate,
    SoilRecordResponse,
)
from backend.app.services.soil_advisory import evaluate_soil_health

router = APIRouter(prefix="/api/soil-records", tags=["Soil Records"])


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


@router.get("/summary")
def get_soil_summary(db: Session = Depends(get_db)):
    count, average_ph, average_n, average_p, average_k = db.query(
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

    avg_om = db.query(func.avg(SoilRecord.organic_matter)).scalar()
    avg_moisture = db.query(func.avg(SoilRecord.moisture)).scalar()

    recent = (
        db.query(SoilRecord)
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
def export_soil_records_csv(db: Session = Depends(get_db)):
    """Export all soil records as a downloadable CSV."""
    records = db.query(SoilRecord).order_by(SoilRecord.created_at.desc(), SoilRecord.id.desc()).all()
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
def evaluate_soil_data(record: SoilRecordCreate):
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


@router.get("/{record_id}/advisory")
def get_soil_record_advisory(record_id: int, db: Session = Depends(get_db)):
    """Get agronomic evaluation, health index, and crop recommendations for a saved record."""
    record = db.get(SoilRecord, record_id)
    if not record:
        raise HTTPException(status_code=404, detail="Soil record not found")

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

    new_record = SoilRecord(**record.model_dump())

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
    search: str | None = Query(default=None, description="Search sample code or farm/field"),
    limit: int = Query(default=100, ge=1, le=500),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
):
    query = db.query(SoilRecord)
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
def get_soil_record(record_id: int, db: Session = Depends(get_db)):
    record = db.get(SoilRecord, record_id)

    if not record:
        raise HTTPException(status_code=404, detail="Soil record not found")

    return record


@router.patch("/{record_id}", response_model=SoilRecordResponse)
def update_soil_record(
    record_id: int,
    updates: SoilRecordUpdate,
    db: Session = Depends(get_db),
):
    record = db.get(SoilRecord, record_id)

    if not record:
        raise HTTPException(status_code=404, detail="Soil record not found")

    changes = updates.model_dump(exclude_unset=True)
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
def delete_soil_record(record_id: int, db: Session = Depends(get_db)):
    record = db.get(SoilRecord, record_id)

    if not record:
        raise HTTPException(status_code=404, detail="Soil record not found")

    db.delete(record)
    try:
        db.commit()
    except Exception as exc:
        db.rollback()
        raise HTTPException(status_code=500, detail="Failed to delete soil record.") from exc

    return None
