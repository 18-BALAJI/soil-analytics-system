from typing import Annotated
from datetime import datetime, timezone

from fastapi import Depends, HTTPException, Request, status
from sqlalchemy.orm import Session

from backend.app.core.database import SessionLocal
from backend.app.core.security import decode_access_token
from backend.app.models import RefreshToken, User


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def get_current_user(request: Request, db: Annotated[Session, Depends(get_db)]) -> User:
    token = request.cookies.get("soil_access")
    payload = decode_access_token(token) if token else None
    if not payload:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Authentication required.")
    session = db.get(RefreshToken, payload.get("sid"))
    user = db.get(User, int(payload.get("sub", 0)))
    if not session or session.revoked_at or session.expires_at <= datetime.now(timezone.utc) or not user or not user.is_active:
        raise HTTPException(status_code=401, detail="Authentication required.")
    return user


CurrentUser = Annotated[User, Depends(get_current_user)]


def require_roles(*allowed: str):
    def dependency(user: CurrentUser) -> User:
        roles = {role.name for role in user.roles}
        if not roles.intersection(allowed):
            raise HTTPException(status_code=403, detail="You do not have permission to perform this action.")
        return user
    return dependency


def check_origin(request: Request) -> None:
    origin = request.headers.get("origin")
    from backend.app.core.config import settings
    if origin and origin not in settings.cors_origin_list:
        raise HTTPException(status_code=403, detail="Request origin is not allowed.")
