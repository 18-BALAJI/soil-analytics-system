from datetime import datetime, timedelta, timezone
import secrets
import re

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Request, Response, status
from fastapi.responses import JSONResponse
import hashlib
import logging
from sqlalchemy import func
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from backend.app.core.auth_dependencies import check_origin, get_db
from backend.app.core.config import settings
from backend.app.core.database import SessionLocal
from backend.app.core.security import (
    create_access_token, hash_opaque_token, hash_otp, hash_password,
    new_otp, verify_password, decode_access_token,
)
from backend.app.models import LoginAuditLog, OtpVerification, RefreshToken, Role, User
from backend.app.schemas.auth import IdentifierInput, LoginInput, OtpVerifyInput, PasswordResetInput, RegisterInput, SendOtpInput
from backend.app.services.auth_delivery import deliver_otp, require_delivery_configured

router = APIRouter(prefix="/api/auth", tags=["Authentication"])
logger = logging.getLogger(__name__)
ACCESS_COOKIE = "soil_access"
REFRESH_COOKIE = "soil_refresh"
CSRF_COOKIE = "soil_csrf"


def _identify(raw: str) -> tuple[str, str]:
    value = raw.strip()
    if "@" in value:
        cleaned = value.casefold()
        if not re.fullmatch(r"[^\s@]+@[^\s@]+\.[^\s@]+", cleaned):
            raise HTTPException(422, "Enter a valid email address.")
        return cleaned, "email"
    try:
        import phonenumbers
    except ImportError:
        phonenumbers = None
    if phonenumbers is not None:
        try:
            number = phonenumbers.parse(value, None)
            if not phonenumbers.is_valid_number(number):
                raise ValueError
            return phonenumbers.format_number(number, phonenumbers.PhoneNumberFormat.E164), "phone"
        except Exception as exc:
            raise HTTPException(422, "Enter a valid phone number in international format, such as +919876543210.") from exc
    else:
        # This strict E.164 fallback keeps development startup possible until
        # the declared phone validation dependency is installed.
        digits = value.replace(" ", "").replace("-", "").replace("(", "").replace(")", "")
        if not re.fullmatch(r"\+[1-9]\d{7,14}", digits):
            raise HTTPException(422, "Enter a valid phone number in international format, such as +919876543210.")
        if digits.startswith("+91") and not re.fullmatch(r"\+91[6-9]\d{9}", digits):
            raise HTTPException(422, "Enter a valid Indian mobile number.")
        return digits, "phone"


def _user_by_identifier(db: Session, identifier: str, kind: str) -> User | None:
    if kind == "email":
        return db.query(User).filter(User.normalized_email == identifier).first()
    return db.query(User).filter(User.phone_number == identifier).first()


def _check_rate(db: Session, request: Request) -> None:
    ip = request.client.host if request.client else None
    since = datetime.now(timezone.utc) - timedelta(minutes=10)
    count = db.query(func.count(LoginAuditLog.id)).filter(
        LoginAuditLog.ip_address == ip,
        LoginAuditLog.event_type.in_(("login_failed", "otp_failed")),
        LoginAuditLog.created_at >= since,
    ).scalar() or 0
    if count >= 20:
        raise HTTPException(429, "Too many requests. Try again later.")


def _check_identifier_rate(db: Session, identifier: str) -> None:
    cutoff = datetime.now(timezone.utc) - timedelta(minutes=10)
    identifier_digest = hashlib.sha256(identifier.encode()).hexdigest()
    last_reset = (
        db.query(LoginAuditLog.created_at)
        .filter(
            LoginAuditLog.identifier_hash == identifier_digest,
            LoginAuditLog.event_type == "password_reset",
            LoginAuditLog.created_at >= cutoff,
        )
        .order_by(LoginAuditLog.created_at.desc())
        .scalar()
    )
    window_start = max(cutoff, last_reset) if last_reset else cutoff
    failures = db.query(func.count(LoginAuditLog.id)).filter(
        LoginAuditLog.identifier_hash == identifier_digest,
        LoginAuditLog.event_type == "login_failed",
        LoginAuditLog.created_at >= window_start,
    ).scalar() or 0
    if failures >= 8:
        raise HTTPException(429, "Too many requests. Try again later.")


def _issue_otp(db: Session, user: User | None, identifier: str, kind: str, purpose: str, remember_me: bool = False) -> str:
    now = datetime.now(timezone.utc)
    latest = db.query(OtpVerification).filter(
        OtpVerification.identifier == identifier,
        OtpVerification.purpose == purpose,
        OtpVerification.consumed_at.is_(None),
    ).order_by(OtpVerification.created_at.desc()).first()
    if latest and (now - latest.created_at).total_seconds() < settings.OTP_RESEND_COOLDOWN_SECONDS:
        raise HTTPException(429, "Please wait before requesting another code.")
    if latest:
        latest.consumed_at = now
    code = new_otp()
    db.add(OtpVerification(
        user_id=user.id if user else None,
        identifier=identifier,
        identifier_type=kind,
        purpose=purpose,
        otp_hash=hash_otp(code),
        expires_at=now + timedelta(minutes=5),
        attempts=0,
        remember_me=remember_me,
    ))
    db.flush()
    return code


def _deliver_background(identifier: str, kind: str, code: str, purpose: str, ip: str | None) -> None:
    db = SessionLocal()
    try:
        deliver_otp(identifier, kind, code, purpose)
        db.add(LoginAuditLog(event_type="otp_delivery_accepted", identifier_hash=hashlib.sha256(identifier.encode()).hexdigest(), ip_address=ip))
        db.commit()
    except Exception as exc:
        # Do not expose provider details, account existence, or credentials in
        # the response/log. In particular, 2Factor embeds the API key in its URL.
        logger.error("OTP delivery failed (channel=%s, error=%s).", "email" if kind == "email" else "sms", type(exc).__name__)
        # Expire the undelivered OTP so failed network/SMTP attempts do not lock
        # the user out with the resend cooldown.
        undelivered = db.query(OtpVerification).filter(
            OtpVerification.identifier == identifier,
            OtpVerification.purpose == purpose,
            OtpVerification.consumed_at.is_(None),
        ).all()
        now = datetime.now(timezone.utc)
        for row in undelivered:
            row.consumed_at = now
        db.add(LoginAuditLog(event_type="otp_delivery_failed", identifier_hash=hashlib.sha256(identifier.encode()).hexdigest(), ip_address=ip))
        db.commit()
    finally:
        db.close()


def _deliver(
    db: Session,
    identifier: str,
    kind: str,
    code: str,
    purpose: str,
    request: Request,
    background_tasks: BackgroundTasks | None = None,
) -> bool:
    ip = request.client.host if request.client else None
    db.add(LoginAuditLog(event_type="otp_requested", ip_address=ip))
    db.commit()
    if background_tasks is not None:
        background_tasks.add_task(_deliver_background, identifier, kind, code, purpose, ip)
        return True
    _deliver_background(identifier, kind, code, purpose, ip)
    return True


def _create_session(db: Session, user: User, response: Response, request: Request, remember_me: bool = False) -> None:
    opaque = secrets.token_urlsafe(48)
    lifetime_days = 30 if remember_me else settings.REFRESH_TOKEN_EXPIRE_DAYS
    expires = datetime.now(timezone.utc) + timedelta(days=lifetime_days)
    session = RefreshToken(user_id=user.id, token_hash=hash_opaque_token(opaque), expires_at=expires, remember_me=remember_me)
    db.add(session)
    user.last_login_at = datetime.now(timezone.utc)
    db.add(LoginAuditLog(
        user_id=user.id,
        event_type="login_success",
        ip_address=request.client.host if request.client else None,
    ))
    db.commit()
    roles = [role.name for role in user.roles]
    access = create_access_token(user.id, session.id, roles)
    secure = settings.APP_ENV.lower() == "production"
    response.set_cookie(ACCESS_COOKIE, access, httponly=True, secure=secure, samesite="strict", max_age=settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60, path="/")
    response.set_cookie(REFRESH_COOKIE, opaque, httponly=True, secure=secure, samesite="strict", max_age=lifetime_days * 86400, path="/api/auth")
    response.set_cookie(CSRF_COOKIE, secrets.token_urlsafe(32), httponly=False, secure=secure, samesite="strict", max_age=lifetime_days * 86400, path="/")


def _consume_otp(db: Session, identifier: str, purpose: str, code: str, request: Request) -> OtpVerification:
    identifier_digest = hashlib.sha256(identifier.encode()).hexdigest()
    ip = request.client.host if request.client else None
    otp = db.query(OtpVerification).filter(
        OtpVerification.identifier == identifier,
        OtpVerification.purpose == purpose,
        OtpVerification.consumed_at.is_(None),
    ).order_by(OtpVerification.created_at.desc()).first()
    if not otp:
        db.add(LoginAuditLog(event_type="otp_failed", identifier_hash=identifier_digest, ip_address=ip))
        db.commit()
        raise HTTPException(400, "The code is invalid or expired.")
    if otp.expires_at <= datetime.now(timezone.utc):
        otp.consumed_at = datetime.now(timezone.utc)
        db.add(LoginAuditLog(event_type="otp_failed", user_id=otp.user_id, identifier_hash=identifier_digest, ip_address=ip))
        db.commit()
        raise HTTPException(400, "The code is invalid or expired.")
    otp.attempts += 1
    if otp.attempts > settings.OTP_MAX_ATTEMPTS:
        otp.consumed_at = datetime.now(timezone.utc)
        db.add(LoginAuditLog(event_type="otp_failed", user_id=otp.user_id, identifier_hash=identifier_digest, ip_address=ip))
        db.commit()
        raise HTTPException(429, "Too many attempts. Request a new code.")
    if not secrets.compare_digest(otp.otp_hash, hash_otp(code)):
        db.add(LoginAuditLog(event_type="otp_failed", user_id=otp.user_id, identifier_hash=identifier_digest, ip_address=ip))
        db.commit()
        raise HTTPException(400, "The code is invalid or expired.")
    otp.consumed_at = datetime.now(timezone.utc)
    return otp


@router.post("/register", status_code=202, summary="Register and send verification code")
def register(payload: RegisterInput, request: Request, response: Response, background_tasks: BackgroundTasks, db: Session = Depends(get_db)):
    check_origin(request)
    _check_rate(db, request)
    identifier, kind = _identify(payload.email or payload.phone_number or "")
    require_delivery_configured(kind)
    existing = _user_by_identifier(db, identifier, kind)
    message = {"message": "Registration request accepted. A code may arrive if the identifier is eligible and provider delivery succeeds."}
    # Identical response for an existing identifier avoids account enumeration.
    # If the account exists but is still unverified, allow re-issuing the OTP once cooldown elapsed.
    if existing:
        if existing.is_active:
            return message
        try:
            code = _issue_otp(db, existing, identifier, kind, "register")
        except HTTPException as exc:
            if exc.status_code == 429:
                return message
            raise
        if not existing.is_email_verified and not existing.is_phone_verified and existing.last_login_at is None:
            existing.full_name = payload.full_name.strip()
            existing.password_hash = hash_password(payload.password)
        _deliver(db, identifier, kind, code, "register", request, background_tasks)
        return message
    role = db.query(Role).filter(Role.name == "FARMER").one()
    user = User(
        full_name=payload.full_name.strip(),
        email=identifier if kind == "email" else None,
        normalized_email=identifier if kind == "email" else None,
        phone_number=identifier if kind == "phone" else None,
        password_hash=hash_password(payload.password),
        roles=[role],
    )
    db.add(user)
    try:
        db.flush()
    except IntegrityError:
        db.rollback()
        return message
    code = _issue_otp(db, user, identifier, kind, "register")
    _deliver(db, identifier, kind, code, "register", request, background_tasks)
    return message


@router.post("/send-otp", status_code=202, summary="Resend a verification code")
def send_otp(payload: SendOtpInput, request: Request, background_tasks: BackgroundTasks, db: Session = Depends(get_db)):
    check_origin(request)
    _check_rate(db, request)
    identifier, kind = _identify(payload.identifier)
    require_delivery_configured(kind)
    _check_identifier_rate(db, identifier)
    user = _user_by_identifier(db, identifier, kind)
    purpose = payload.purpose
    # Keep status and response shape identical for identifiers that cannot receive a code.
    verified = bool(user and (user.is_email_verified if kind == "email" else user.is_phone_verified))
    unverified_pending = bool(user and not user.is_active and not verified and user.last_login_at is None)
    allowed = bool(user and (
        (purpose == "register" and not user.is_active)
        or (purpose == "login" and ((user.is_active and verified) or unverified_pending))
        or (purpose == "password_reset" and user.is_active and verified)
    ))
    if not allowed:
        return {"message": "Request accepted. A code may arrive if the account is eligible and provider delivery succeeds."}
    try:
        code = _issue_otp(db, user, identifier, kind, purpose)
    except HTTPException as exc:
        if exc.status_code == 429:
            return {"message": "Request accepted. A code may arrive if the account is eligible and provider delivery succeeds."}
        raise
    _deliver(db, identifier, kind, code, purpose, request, background_tasks)
    return {"message": "Request accepted. A code may arrive if the account is eligible and provider delivery succeeds."}


@router.post("/login", summary="Verify email or mobile number and password to establish session")
def login(payload: LoginInput, request: Request, response: Response, background_tasks: BackgroundTasks, db: Session = Depends(get_db)):
    check_origin(request)
    _check_rate(db, request)
    identifier, kind = _identify(payload.identifier)
    _check_identifier_rate(db, identifier)
    user = _user_by_identifier(db, identifier, kind)
    if not user or not verify_password(payload.password, user.password_hash):
        db.add(LoginAuditLog(user_id=user.id if user else None, event_type="login_failed", identifier_hash=hashlib.sha256(identifier.encode()).hexdigest(), ip_address=request.client.host if request.client else None))
        db.commit()
        raise HTTPException(401, "Invalid email/mobile number or password.")

    verified = user.is_email_verified if kind == "email" else user.is_phone_verified
    unverified_pending = not user.is_active and not verified and user.last_login_at is None
    if not user.is_active and not unverified_pending:
        db.add(LoginAuditLog(user_id=user.id, event_type="login_failed", identifier_hash=hashlib.sha256(identifier.encode()).hexdigest(), ip_address=request.client.host if request.client else None))
        db.commit()
        raise HTTPException(403, "Account is not active. Contact your administrator.")

    if unverified_pending or not verified:
        otp_purpose = "register" if unverified_pending else "login"
        require_delivery_configured(kind)
        try:
            code = _issue_otp(db, user, identifier, kind, otp_purpose, payload.remember_me)
        except HTTPException as exc:
            if exc.status_code == 429:
                return JSONResponse(
                    status_code=202,
                    content={
                        "verification_required": True,
                        "purpose": otp_purpose,
                        "message": "Your account is not verified yet. Enter the 6-digit code sent to your email or mobile number.",
                    },
                )
            raise
        _deliver(db, identifier, kind, code, otp_purpose, request, background_tasks)
        return JSONResponse(
            status_code=202,
            content={
                "verification_required": True,
                "purpose": otp_purpose,
                "message": "Please verify your account first. A 6-digit verification code has been sent.",
            },
        )

    _create_session(db, user, response, request, remember_me=payload.remember_me)
    return {
        "verification_required": False,
        "user": _user_out(user),
        "message": "Signed in successfully.",
    }


@router.post("/verify-otp", summary="Verify code and establish session")
def verify_otp(payload: OtpVerifyInput, request: Request, response: Response, db: Session = Depends(get_db)):
    check_origin(request)
    _check_rate(db, request)
    identifier, kind = _identify(payload.identifier)
    otp = _consume_otp(db, identifier, payload.purpose, payload.code, request)
    user = db.get(User, otp.user_id) if otp.user_id else _user_by_identifier(db, identifier, kind)
    if not user:
        db.commit()
        raise HTTPException(400, "The code is invalid or expired.")
    if payload.purpose == "register":
        setattr(user, "is_email_verified" if kind == "email" else "is_phone_verified", True)
        user.is_active = True
    elif not user.is_active:
        verified = user.is_email_verified if kind == "email" else user.is_phone_verified
        if not verified and user.last_login_at is None:
            setattr(user, "is_email_verified" if kind == "email" else "is_phone_verified", True)
            user.is_active = True
        else:
            db.commit()
            raise HTTPException(403, "Account is not active.")
    db.commit()
    if payload.purpose == "register":
        db.add(LoginAuditLog(user_id=user.id, event_type="account_verified", ip_address=request.client.host if request.client else None))
    _create_session(db, user, response, request, remember_me=otp.remember_me)
    return {"user": _user_out(user), "message": "Verification complete."}


@router.post("/forgot-password", status_code=202, summary="Request password reset code")
def forgot_password(payload: IdentifierInput, request: Request, background_tasks: BackgroundTasks, db: Session = Depends(get_db)):
    check_origin(request)
    _check_rate(db, request)
    identifier, kind = _identify(payload.identifier)
    require_delivery_configured(kind)
    user = _user_by_identifier(db, identifier, kind)
    message = "Password reset request accepted. A code may arrive if an active account exists and provider delivery succeeds."
    if not user or not user.is_active:
        return {"message": message}
    try:
        code = _issue_otp(db, user, identifier, kind, "password_reset")
    except HTTPException as exc:
        if exc.status_code == 429:
            return {"message": message}
        raise
    _deliver(db, identifier, kind, code, "password_reset", request, background_tasks)
    return {"message": message}


@router.post("/reset-password", summary="Verify reset code and set password")
def reset_password(payload: PasswordResetInput, request: Request, response: Response, db: Session = Depends(get_db)):
    check_origin(request)
    _check_rate(db, request)
    identifier, kind = _identify(payload.identifier)
    otp = _consume_otp(db, identifier, "password_reset", payload.code, request)
    user = db.get(User, otp.user_id) if otp.user_id else None
    if not user or not user.is_active:
        db.commit()
        raise HTTPException(400, "The code is invalid or expired.")
    user.password_hash = hash_password(payload.new_password)
    db.add(LoginAuditLog(
        user_id=user.id,
        event_type="password_reset",
        identifier_hash=hashlib.sha256(identifier.encode()).hexdigest(),
        ip_address=request.client.host if request.client else None,
    ))
    for session in db.query(RefreshToken).filter(RefreshToken.user_id == user.id, RefreshToken.revoked_at.is_(None)):
        session.revoked_at = datetime.now(timezone.utc)
    db.commit()
    secure = settings.APP_ENV.lower() == "production"
    response.delete_cookie(ACCESS_COOKIE, path="/", secure=secure, httponly=True, samesite="strict")
    response.delete_cookie(REFRESH_COOKIE, path="/api/auth", secure=secure, httponly=True, samesite="strict")
    response.delete_cookie(CSRF_COOKIE, path="/", secure=secure, samesite="strict")
    return {"message": "Password updated. Please sign in again."}


@router.post("/refresh", summary="Rotate refresh token")
def refresh(request: Request, response: Response, db: Session = Depends(get_db)):
    check_origin(request)
    opaque = request.cookies.get(REFRESH_COOKIE)
    session = db.query(RefreshToken).filter(RefreshToken.token_hash == hash_opaque_token(opaque or "")).first()
    now = datetime.now(timezone.utc)
    if not session or session.revoked_at or session.expires_at <= now:
        raise HTTPException(401, "Refresh session is invalid or expired.")
    user = db.get(User, session.user_id)
    if not user or not user.is_active:
        raise HTTPException(401, "Refresh session is invalid or expired.")
    opaque_new = secrets.token_urlsafe(48)
    session.token_hash = hash_opaque_token(opaque_new)
    db.commit()
    access = create_access_token(user.id, session.id, [role.name for role in user.roles])
    secure = settings.APP_ENV.lower() == "production"
    response.set_cookie(ACCESS_COOKIE, access, httponly=True, secure=secure, samesite="strict", max_age=settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60, path="/")
    remaining = max(1, int((session.expires_at - now).total_seconds()))
    response.set_cookie(REFRESH_COOKIE, opaque_new, httponly=True, secure=secure, samesite="strict", max_age=remaining, path="/api/auth")
    return {"message": "Session refreshed."}


@router.post("/logout", summary="Revoke current session")
def logout(request: Request, response: Response, db: Session = Depends(get_db)):
    check_origin(request)
    payload = decode_access_token(request.cookies.get(ACCESS_COOKIE, ""))
    if payload:
        session = db.get(RefreshToken, payload.get("sid"))
        if session and not session.revoked_at:
            session.revoked_at = datetime.now(timezone.utc)
            db.commit()
    secure = settings.APP_ENV.lower() == "production"
    response.delete_cookie(ACCESS_COOKIE, path="/", secure=secure, httponly=True, samesite="strict")
    response.delete_cookie(REFRESH_COOKIE, path="/api/auth", secure=secure, httponly=True, samesite="strict")
    response.delete_cookie(CSRF_COOKIE, path="/", secure=secure, samesite="strict")
    return {"message": "Signed out."}


@router.get("/me", summary="Current account and roles")
def me(request: Request, db: Session = Depends(get_db)):
    payload = decode_access_token(request.cookies.get(ACCESS_COOKIE, ""))
    session = db.get(RefreshToken, payload.get("sid")) if payload else None
    user = db.get(User, int(payload["sub"])) if payload else None
    if not session or session.revoked_at or session.expires_at <= datetime.now(timezone.utc) or not user or not user.is_active:
        raise HTTPException(401, "Authentication required.")
    return _user_out(user)


def _user_out(user: User) -> dict:
    return {
        "id": user.id,
        "full_name": user.full_name,
        "email": user.email,
        "phone_number": user.phone_number,
        "roles": [role.name for role in user.roles],
        "is_email_verified": user.is_email_verified,
        "is_phone_verified": user.is_phone_verified,
    }
