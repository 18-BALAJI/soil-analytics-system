
from fastapi import APIRouter, Depends, HTTPException, status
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
        SoilRecord.sample_code == record.sample_code
    ).first()

    if existing:
        raise HTTPException(
            status_code=409,
            detail="Sample code already exists",
        )

    new_record = SoilRecord(**record.model_dump())

    db.add(new_record)
    db.commit()
    db.refresh(new_record)

    return new_record


@router.get("/", response_model=list[SoilRecordResponse])
def get_soil_records(db: Session = Depends(get_db)):
    return db.query(SoilRecord).order_by(SoilRecord.id.desc()).all()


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

    for field, value in updates.model_dump(exclude_unset=True).items():
        setattr(record, field, value)

    db.commit()
    db.refresh(record)

    return record


@router.delete("/{record_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_soil_record(record_id: int, db: Session = Depends(get_db)):
    record = db.get(SoilRecord, record_id)

    if not record:
        raise HTTPException(status_code=404, detail="Soil record not found")

    db.delete(record)
    db.commit()

    return None
