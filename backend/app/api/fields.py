"""Structured Farm & Field Parcel API."""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, or_
from sqlalchemy.orm import Session

from backend.app.core.auth_dependencies import CurrentUser, get_current_user
from backend.app.core.database import SessionLocal
from backend.app.models import SoilField, SoilRecord
from backend.app.schemas.field import SoilFieldCreate, SoilFieldResponse, SoilFieldUpdate

router = APIRouter(prefix="/api/fields", tags=["Farms & Fields"], dependencies=[Depends(get_current_user)])


def _get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def _can_see_all(user) -> bool:
    return bool({role.name for role in user.roles}.intersection({"ADMIN", "AGRONOMIST"}))


def _get_visible_field(db: Session, field_id: int, user) -> SoilField:
    field_obj = db.get(SoilField, field_id)
    if not field_obj or (not _can_see_all(user) and field_obj.owner_id != user.id):
        raise HTTPException(status_code=404, detail="Field not found")
    return field_obj


def _serialize_field(db: Session, field_obj: SoilField) -> dict:
    rec_count = (
        db.query(func.count(SoilRecord.id))
        .filter(SoilRecord.field_id == field_obj.id)
        .scalar()
        or 0
    )
    payload = SoilFieldResponse.model_validate(field_obj).model_dump()
    payload["record_count"] = int(rec_count)
    return payload


@router.post("/", response_model=SoilFieldResponse, status_code=status.HTTP_201_CREATED)
def create_field(payload: SoilFieldCreate, user: CurrentUser, db: Session = Depends(_get_db)):
    existing = (
        db.query(SoilField)
        .filter(func.upper(func.trim(SoilField.field_code)) == payload.field_code)
        .first()
    )
    if existing:
        raise HTTPException(status_code=409, detail="Field code already exists")

    field_obj = SoilField(**payload.model_dump(), owner_id=user.id)
    db.add(field_obj)
    try:
        db.commit()
    except Exception as exc:
        db.rollback()
        raise HTTPException(status_code=500, detail="Failed to create field.") from exc
    db.refresh(field_obj)
    return _serialize_field(db, field_obj)


@router.get("/", response_model=list[SoilFieldResponse])
def list_fields(
    user: CurrentUser,
    search: str | None = Query(default=None),
    limit: int = Query(default=100, ge=1, le=500),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(_get_db),
):
    query = db.query(SoilField)
    if not _can_see_all(user):
        query = query.filter(SoilField.owner_id == user.id)
    if search and search.strip():
        term = f"%{search.strip().upper()}%"
        query = query.filter(
            or_(
                func.upper(SoilField.field_code).like(term),
                func.upper(SoilField.field_name).like(term),
                func.upper(SoilField.farm_name).like(term),
            )
        )
    rows = (
        query.order_by(SoilField.updated_at.desc(), SoilField.id.desc())
        .offset(offset)
        .limit(limit)
        .all()
    )
    return [_serialize_field(db, row) for row in rows]


@router.get("/{field_id}", response_model=SoilFieldResponse)
def get_field(field_id: int, user: CurrentUser, db: Session = Depends(_get_db)):
    field_obj = _get_visible_field(db, field_id, user)
    return _serialize_field(db, field_obj)


@router.patch("/{field_id}", response_model=SoilFieldResponse)
def update_field(
    field_id: int,
    updates: SoilFieldUpdate,
    user: CurrentUser,
    db: Session = Depends(_get_db),
):
    field_obj = _get_visible_field(db, field_id, user)
    for key, val in updates.model_dump(exclude_unset=True).items():
        setattr(field_obj, key, val)
    try:
        db.commit()
    except Exception as exc:
        db.rollback()
        raise HTTPException(status_code=500, detail="Failed to update field.") from exc
    db.refresh(field_obj)
    return _serialize_field(db, field_obj)


@router.delete("/{field_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_field(field_id: int, user: CurrentUser, db: Session = Depends(_get_db)):
    field_obj = _get_visible_field(db, field_id, user)
    db.delete(field_obj)
    try:
        db.commit()
    except Exception as exc:
        db.rollback()
        raise HTTPException(status_code=500, detail="Failed to delete field.") from exc
    return None
