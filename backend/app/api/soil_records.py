
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func
from sqlalchemy.orm import Session

from backend.app.core.database import SessionLocal
from backend.app.models import SoilRecord
from backend.app.schemas.soil_record import (
    SoilRecordCreate,
    SoilRecordUpdate,
    SoilRecordResponse,
)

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
            "recent": [],
        }
    recent = (
        db.query(SoilRecord)
        .order_by(SoilRecord.created_at.desc(), SoilRecord.id.desc())
        .limit(5)
        .all()
    )
    return {
        "total_records": count,
        "average_ph": average_ph,
        "average_nitrogen": average_n,
        "average_phosphorus": average_p,
        "average_potassium": average_k,
        "recent": [
            SoilRecordResponse.model_validate(r).model_dump()
            for r in recent
        ],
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
    limit: int = Query(default=100, ge=1, le=500),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
):
    return (
        db.query(SoilRecord)
        .order_by(SoilRecord.created_at.desc(), SoilRecord.id.desc())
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
