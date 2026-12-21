"""Password, OTP, token, and cookie primitives for authentication."""
import base64
import hashlib
import hmac
import json
import secrets
import time

from backend.app.core.config import settings


def hash_password(password: str) -> str:
    salt = secrets.token_bytes(16)
    digest = hashlib.scrypt(password.encode(), salt=salt, n=2**15, r=8, p=1, maxmem=128 * 1024 * 1024, dklen=64)
    return f"scrypt${base64.urlsafe_b64encode(salt).decode()}${base64.urlsafe_b64encode(digest).decode()}"


def verify_password(password: str, encoded: str) -> bool:
    try:
        scheme, salt_text, digest_text = encoded.split("$", 2)
        if scheme != "scrypt":
            return False
        salt = base64.urlsafe_b64decode(salt_text)
        expected = base64.urlsafe_b64decode(digest_text)
        actual = hashlib.scrypt(password.encode(), salt=salt, n=2**15, r=8, p=1, maxmem=128 * 1024 * 1024, dklen=len(expected))
        return hmac.compare_digest(actual, expected)
    except (ValueError, TypeError):
        return False


def password_meets_minimum(password: str) -> bool:
    return 5 <= len(password) <= 128


def hash_otp(code: str) -> str:
    return hmac.new(settings.OTP_HASH_SECRET.encode(), code.encode(), hashlib.sha256).hexdigest()


def new_otp() -> str:
    return f"{secrets.randbelow(1_000_000):06d}"


def hash_opaque_token(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def create_access_token(user_id: int, session_id: int, roles: list[str]) -> str:
    now = int(time.time())
    header = {"alg": "HS256", "typ": "JWT"}
    payload = {"sub": str(user_id), "sid": session_id, "roles": roles, "iat": now,
               "exp": now + settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60}
    encode = lambda value: base64.urlsafe_b64encode(json.dumps(value, separators=(",", ":")).encode()).rstrip(b"=").decode()
    unsigned = f"{encode(header)}.{encode(payload)}"
    signature = hmac.new(settings.SECRET_KEY.encode(), unsigned.encode(), hashlib.sha256).digest()
    return f"{unsigned}.{base64.urlsafe_b64encode(signature).rstrip(b'=').decode()}"


def decode_access_token(token: str) -> dict | None:
    try:
        head, body, signature = token.split(".")
        unsigned = f"{head}.{body}"
        expected = base64.urlsafe_b64encode(hmac.new(settings.SECRET_KEY.encode(), unsigned.encode(), hashlib.sha256).digest()).rstrip(b"=").decode()
        if not hmac.compare_digest(signature, expected):
            return None
        payload = json.loads(base64.urlsafe_b64decode(body + "=" * (-len(body) % 4)))
        if payload.get("exp", 0) <= int(time.time()) or payload.get("alg") == "none":
            return None
        return payload
    except (ValueError, TypeError, json.JSONDecodeError):
        return None


def create_oauth_state_token(nonce: str, next_path: str, remember_me: bool) -> str:
    now = int(time.time())
    header = {"alg": "HS256", "typ": "JWT"}
    payload = {
        "purpose": "google_oauth_state",
        "nonce": nonce,
        "next": next_path,
        "remember_me": remember_me,
        "iat": now,
        "exp": now + 600,
    }
    encode = lambda value: base64.urlsafe_b64encode(json.dumps(value, separators=(",", ":")).encode()).rstrip(b"=").decode()
    unsigned = f"{encode(header)}.{encode(payload)}"
    signature = hmac.new(settings.SECRET_KEY.encode(), unsigned.encode(), hashlib.sha256).digest()
    return f"{unsigned}.{base64.urlsafe_b64encode(signature).rstrip(b'=').decode()}"


def decode_oauth_state_token(token: str) -> dict | None:
    payload = decode_access_token(token)
    if not payload or payload.get("purpose") != "google_oauth_state":
        return None
    return payload
