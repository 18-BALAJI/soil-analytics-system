from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from backend.app.core.auth_dependencies import CurrentUser, get_current_user, get_db, require_roles
from backend.app.models import Role, User
from backend.app.api.auth import _user_out

router = APIRouter(prefix="/api/admin", tags=["Administration"], dependencies=[Depends(get_current_user)])


class RoleUpdate(BaseModel):
    role: str = Field(pattern="^(ADMIN|AGRONOMIST|FARMER)$")


class ActiveUpdate(BaseModel):
    is_active: bool


@router.get("/users", dependencies=[Depends(require_roles("ADMIN"))])
def list_users(db: Session = Depends(get_db)):
    return {"users": [_user_out(user) | {"is_active": user.is_active, "created_at": user.created_at} for user in db.query(User).order_by(User.created_at.desc()).limit(500).all()]}


@router.put("/users/{user_id}/role", dependencies=[Depends(require_roles("ADMIN"))])
def set_user_role(user_id: int, payload: RoleUpdate, actor: CurrentUser, db: Session = Depends(get_db)):
    if user_id == actor.id:
        raise HTTPException(400, "Use another administrator account to change your own role.")
    target = db.get(User, user_id)
    role = db.query(Role).filter(Role.name == payload.role).first()
    if not target or not role:
        raise HTTPException(404, "User or role not found.")
    target.roles = [role]
    db.commit()
    return _user_out(target)


@router.patch("/users/{user_id}/active", dependencies=[Depends(require_roles("ADMIN"))])
def set_user_active(user_id: int, payload: ActiveUpdate, actor: CurrentUser, db: Session = Depends(get_db)):
    if user_id == actor.id and not payload.is_active:
        raise HTTPException(400, "Use logout to end your own session.")
    target = db.get(User, user_id)
    if not target:
        raise HTTPException(404, "User not found.")
    target.is_active = payload.is_active
    if not payload.is_active:
        from datetime import datetime, timezone
        from backend.app.models import RefreshToken
        for session in db.query(RefreshToken).filter(RefreshToken.user_id == target.id, RefreshToken.revoked_at.is_(None)):
            session.revoked_at = datetime.now(timezone.utc)
    db.commit()
    return {"id": target.id, "is_active": target.is_active}
