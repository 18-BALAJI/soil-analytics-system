from secrets import token_hex

from fastapi import HTTPException
from fastapi.testclient import TestClient
import pytest
from backend.app.api import auth as auth_api
from backend.app.core.database import SessionLocal
from backend.app.core.security import hash_otp, hash_password, password_meets_minimum, verify_password
from backend.app.main import app
from backend.app.models import SoilImage, SoilRecord, User
from backend.app.api.auth import _identify
from backend.app.core.config import Settings
from backend.app.core.config import settings
from backend.app.services.auth_delivery import require_delivery_configured


def _headers(client: TestClient, authenticated: bool = False) -> dict[str, str]:
    headers = {"Origin": "http://localhost:3000"}
    if authenticated:
        headers["X-CSRF-Token"] = client.cookies.get("soil_csrf", "")
    return headers


def test_password_and_otp_hashing():
    encoded = hash_password("Field-Soil-Strong-Password-9!")
    assert encoded.startswith("scrypt$")
    assert verify_password("Field-Soil-Strong-Password-9!", encoded)
    assert not verify_password("incorrect", encoded)
    assert hash_otp("012345") != "012345"
    assert password_meets_minimum("abc12")
    assert not password_meets_minimum("abc1")
    assert _identify("User@Example.COM") == ("user@example.com", "email")
    with pytest.raises(HTTPException):
        _identify("+919876543210")
    with pytest.raises(HTTPException):
        _identify("+91987654321")
    assert Settings(DATABASE_URL="postgresql://localhost/test", DEBUG="release").DEBUG is False

    client = TestClient(app)
    assert client.post("/api/auth/login", json={"identifier": "+919876543210", "password": "secret"}).status_code == 422
    assert client.post("/api/auth/register", json={"full_name": "Mobile Blocked", "email": "+919876543210", "password": "secret1", "terms_accepted": True}).status_code == 422


def test_registration_and_reset_accept_five_character_passwords():
    from backend.app.schemas.auth import PasswordResetInput, RegisterInput

    registration = RegisterInput(full_name="Test User", email="five@example.test", password="abc12", terms_accepted=True)
    reset = PasswordResetInput(identifier="five@example.test", code="123456", new_password="abc12")
    assert registration.password == reset.new_password == "abc12"


def test_email_otp_fails_clearly_when_smtp_is_unconfigured(monkeypatch):
    monkeypatch.setattr(settings, "OTP_DELIVERY_PROVIDER", "")
    monkeypatch.setattr(settings, "EMAIL_OTP_PROVIDER", "smtp")
    monkeypatch.setattr(settings, "SMTP_HOST", "")
    monkeypatch.setattr(settings, "EMAIL_FROM", "")
    with pytest.raises(HTTPException) as exc_info:
        require_delivery_configured("email")
    assert exc_info.value.status_code == 503
    assert "SMTP_HOST" in exc_info.value.detail


def test_otp_registration_ownership_reset_rotation_and_logout(monkeypatch):
    sent_codes: list[tuple[str, str]] = []
    monkeypatch.setattr(auth_api, "deliver_otp", lambda identifier, kind, code, purpose: sent_codes.append((purpose, code)))
    monkeypatch.setattr(auth_api, "require_delivery_configured", lambda _kind: None)
    suffix = token_hex(6)
    alice_email = f"alice-{suffix}@example.test"
    bob_email = f"bob-{suffix}@example.test"
    charlie_email = f"charlie-{suffix}@example.test"
    alice_id = 0
    test_prefix = f"10.{int(suffix[:2], 16)}.{int(suffix[2:4], 16)}"
    alice_test_ip = f"{test_prefix}.1"
    bob_test_ip = f"{test_prefix}.2"
    client = TestClient(app, client=(alice_test_ip, 12345))
    other = TestClient(app, client=(bob_test_ip, 12345))

    try:
        registration = client.post("/api/auth/register", headers=_headers(client), json={
            "full_name": "Alice Farmer", "email": alice_email,
            "password": "Soil-Sense-Strong-92!", "terms_accepted": True,
        })
        assert registration.status_code == 202
        assert "access_token" not in registration.text
        duplicate = client.post("/api/auth/register", headers=_headers(client), json={
            "full_name": "Alice Duplicate", "email": alice_email,
            "password": "Different-Strong-92!", "terms_accepted": True,
        })
        assert duplicate.status_code == registration.status_code
        assert duplicate.json() == registration.json()
        assert len(sent_codes) == 1
        first_code = sent_codes[-1][1]

        db = SessionLocal()
        alice = db.query(User).filter(User.normalized_email == alice_email).one()
        assert not alice.is_active
        alice_id = alice.id
        db.close()

        verified = client.post("/api/auth/verify-otp", headers=_headers(client), json={
            "identifier": alice_email, "code": first_code, "purpose": "register",
        })
        assert verified.status_code == 200
        assert verified.json()["user"]["roles"] == ["FARMER"]
        assert client.cookies.get("soil_access")
        assert client.cookies.get("soil_refresh")
        assert client.get("/api/auth/me").status_code == 200

        created = client.post("/api/soil-records/", headers=_headers(client, True), json={
            "sample_code": f"AUTH-{suffix}", "nitrogen": 100, "phosphorus": 40,
            "potassium": 80, "ph": 6.4, "organic_matter": 2.5, "moisture": 20,
        })
        assert created.status_code == 201
        record_id = created.json()["id"]

        bob = other.post("/api/auth/register", headers=_headers(other), json={
            "full_name": "Bob Farmer", "email": bob_email,
            "password": "Soil-Sense-Strong-93!", "terms_accepted": True,
        })
        assert bob.status_code == 202
        other.post("/api/auth/verify-otp", headers=_headers(other), json={
            "identifier": bob_email, "code": sent_codes[-1][1], "purpose": "register",
        }).raise_for_status()
        assert other.get(f"/api/soil-records/{record_id}").status_code == 404

        def fail_delivery(*_args):
            raise RuntimeError("provider failure")

        monkeypatch.setattr(auth_api, "deliver_otp", fail_delivery)
        failed_delivery = client.post("/api/auth/register", headers=_headers(client, True), json={
            "full_name": "Charlie Farmer", "email": charlie_email,
            "password": "Soil-Sense-Strong-95!", "terms_accepted": True,
        })
        assert failed_delivery.status_code == 202
        retry_after_failure = client.post("/api/auth/register", headers=_headers(client, True), json={
            "full_name": "Charlie Existing", "email": charlie_email,
            "password": "Soil-Sense-Strong-95!", "terms_accepted": True,
        })
        assert retry_after_failure.status_code == failed_delivery.status_code
        assert retry_after_failure.json() == failed_delivery.json()
        monkeypatch.setattr(auth_api, "deliver_otp", lambda identifier, kind, code, purpose: sent_codes.append((purpose, code)))

        old_refresh = client.cookies.get("soil_refresh")
        rotated = client.post("/api/auth/refresh", headers=_headers(client, True))
        assert rotated.status_code == 200
        assert client.cookies.get("soil_refresh") != old_refresh

        client.post("/api/auth/forgot-password", headers=_headers(client, True), json={"identifier": alice_email}).raise_for_status()
        reset_code = sent_codes[-1][1]
        reset = client.post("/api/auth/reset-password", headers=_headers(client, True), json={
            "identifier": alice_email, "code": reset_code, "new_password": "New-Soil-Strong-94!",
        })
        assert reset.status_code == 200
        assert client.get("/api/soil-records/summary").status_code == 401

        bad_login = client.post("/api/auth/login", headers=_headers(client), json={
            "identifier": alice_email, "password": "Wrong-Password-1!", "remember_me": True,
        })
        assert bad_login.status_code == 401

        sent_codes.clear()
        login = client.post("/api/auth/login", headers=_headers(client), json={
            "identifier": alice_email, "password": "New-Soil-Strong-94!", "remember_me": True,
        })
        assert login.status_code == 200
        assert login.json()["verification_required"] is False
        assert len(sent_codes) == 0
        assert client.cookies.get("soil_access")
        assert client.get("/api/soil-records/summary").status_code == 200

        assert client.post("/api/auth/logout", headers=_headers(client, True)).status_code == 200
        assert client.get("/api/soil-records/summary").status_code == 401
        replay = client.post("/api/auth/verify-otp", headers=_headers(client), json={
            "identifier": alice_email, "code": reset_code, "purpose": "login",
        })
        assert replay.status_code == 400
    finally:
        db = SessionLocal()
        owned_ids = [row[0] for row in db.query(SoilRecord.id).filter(SoilRecord.owner_id.in_((alice_id,))).all()]
        if owned_ids:
            db.query(SoilImage).filter(SoilImage.soil_id.in_(owned_ids)).delete(synchronize_session=False)
        db.query(SoilRecord).filter(SoilRecord.owner_id == alice_id).delete(synchronize_session=False)
        db.query(User).filter(User.normalized_email.in_((alice_email, bob_email, charlie_email))).delete(synchronize_session=False)
        db.commit()
        db.close()
        client.close()
        other.close()


def test_sensitive_record_endpoints_require_session():
    client = TestClient(app)
    try:
        assert client.get("/api/soil-records/").status_code == 401
        assert client.get("/api/soil-images/").status_code == 401
        assert client.get("/api/assessments/1").status_code == 401
    finally:
        client.close()


def test_smtp_prefers_ipv4_and_retries_transient_dns(monkeypatch):
    import socket
    from backend.app.services import auth_delivery

    calls = {"v4": 0}

    def fake_getaddrinfo(host, port, family=0, type=0):
        if family == socket.AF_INET:
            calls["v4"] += 1
            if calls["v4"] == 1:
                raise socket.gaierror("temporary dns failure")
            return [(socket.AF_INET, socket.SOCK_STREAM, 6, "", ("192.0.2.10", port))]
        return [(socket.AF_INET6, socket.SOCK_STREAM, 6, "", ("2001:db8::1", port, 0, 0))]

    monkeypatch.setattr(socket, "getaddrinfo", fake_getaddrinfo)
    resolved = auth_delivery._resolve_smtp_ips("smtp.example.com", 465)
    assert resolved == [(socket.AF_INET, "192.0.2.10")]


def test_failed_otp_delivery_does_not_lock_resend_cooldown(monkeypatch):
    suffix = token_hex(6)
    email = f"retry-{suffix}@example.test"
    user_id = 0
    ip = f"10.{int(suffix[:2], 16)}.{int(suffix[2:4], 16)}.9"
    client = TestClient(app, client=(ip, 12345))
    try:
        monkeypatch.setattr(auth_api, "require_delivery_configured", lambda _kind: None)

        def fail_once(*_args):
            raise TimeoutError("smtp timeout")

        monkeypatch.setattr(auth_api, "deliver_otp", fail_once)
        r1 = client.post("/api/auth/register", headers=_headers(client), json={
            "full_name": "Retry User", "email": email,
            "password": "Soil-Sense-Strong-99!", "terms_accepted": True,
        })
        assert r1.status_code == 202

        sent_codes: list[str] = []
        monkeypatch.setattr(auth_api, "deliver_otp", lambda _id, _k, code, _p: sent_codes.append(code))
        r2 = client.post("/api/auth/send-otp", headers=_headers(client), json={
            "identifier": email, "purpose": "register",
        })
        assert r2.status_code == 202
        assert len(sent_codes) == 1

        db = SessionLocal()
        user_id = db.query(User.id).filter(User.normalized_email == email).scalar() or 0
        db.close()
    finally:
        if user_id:
            db = SessionLocal()
            db.query(User).filter(User.id == user_id).delete(synchronize_session=False)
            db.commit()
            db.close()
        client.close()


def test_unverified_pending_user_can_complete_verification_via_login_and_admin_disabled_stays_blocked(monkeypatch):
    sent_codes: list[tuple[str, str]] = []
    monkeypatch.setattr(auth_api, "require_delivery_configured", lambda _kind: None)
    monkeypatch.setattr(auth_api, "deliver_otp", lambda _id, _k, code, purpose: sent_codes.append((purpose, code)))

    suffix = token_hex(6)
    email = f"pending-{suffix}@example.test"
    user_id = 0
    ip = f"10.{int(suffix[:2], 16)}.{int(suffix[2:4], 16)}.11"
    client = TestClient(app, client=(ip, 12345))
    try:
        # Step 1: Register without completing registration OTP
        reg = client.post("/api/auth/register", headers=_headers(client), json={
            "full_name": "Pending User", "email": email,
            "password": "Soil-Pending-99!", "terms_accepted": True,
        })
        assert reg.status_code == 202
        assert len(sent_codes) == 1
        reg_code = sent_codes[-1][1]

        # Step 2: Unverified user logging in immediately redirects back to verification without 429 crash
        login1 = client.post("/api/auth/login", headers=_headers(client), json={
            "identifier": email, "password": "Soil-Pending-99!", "remember_me": False,
        })
        assert login1.status_code == 202
        assert login1.json()["verification_required"] is True
        assert login1.json()["purpose"] == "register"

        # Immediate double-click login within cooldown should not throw 429
        login2 = client.post("/api/auth/login", headers=_headers(client), json={
            "identifier": email, "password": "Soil-Pending-99!", "remember_me": False,
        })
        assert login2.status_code == 202
        assert login2.json()["verification_required"] is True

        # Step 3: Verify registration OTP activates account and establishes session
        verify = client.post("/api/auth/verify-otp", headers=_headers(client), json={
            "identifier": email, "code": reg_code, "purpose": "register",
        })
        assert verify.status_code == 200
        assert verify.json()["user"]["is_email_verified"] is True
        assert client.get("/api/auth/me").status_code == 200

        # Step 4: Verified returning user signs in with password ONLY (no OTP requested)
        client.post("/api/auth/logout", headers=_headers(client, True)).raise_for_status()
        sent_codes.clear()
        direct_login = client.post("/api/auth/login", headers=_headers(client), json={
            "identifier": email, "password": "Soil-Pending-99!", "remember_me": False,
        })
        assert direct_login.status_code == 200
        assert direct_login.json()["verification_required"] is False
        assert len(sent_codes) == 0
        assert client.get("/api/auth/me").status_code == 200

        # Step 5: Admin disables the already-verified user -> login blocked cleanly (403), no OTP
        db = SessionLocal()
        u = db.query(User).filter(User.normalized_email == email).one()
        user_id = u.id
        u.is_active = False
        db.commit()
        db.close()

        sent_codes.clear()
        client.cookies.clear()
        blocked = client.post("/api/auth/login", headers=_headers(client), json={
            "identifier": email, "password": "Soil-Pending-99!", "remember_me": False,
        })
        assert blocked.status_code == 403
        assert len(sent_codes) == 0
    finally:
        if user_id:
            db = SessionLocal()
            db.query(User).filter(User.id == user_id).delete(synchronize_session=False)
            db.commit()
            db.close()
        else:
            db = SessionLocal()
            db.query(User).filter(User.normalized_email == email).delete(synchronize_session=False)
            db.commit()
            db.close()
        client.close()


def test_reregister_updates_unverified_password_and_reset_clears_lockout(monkeypatch):
    sent_codes: list[tuple[str, str]] = []
    monkeypatch.setattr(auth_api, "require_delivery_configured", lambda _kind: None)

    def fail_delivery(*_args):
        raise TimeoutError("smtp down")

    suffix = token_hex(6)
    email = f"rereg-{suffix}@example.test"
    user_id = 0
    ip = f"10.{int(suffix[:2], 16)}.{int(suffix[2:4], 16)}.13"
    client = TestClient(app, client=(ip, 12345))
    try:
        # 1. Initial registration fails delivery -> unverified row remains with old password
        monkeypatch.setattr(auth_api, "deliver_otp", fail_delivery)
        assert client.post("/api/auth/register", headers=_headers(client), json={
            "full_name": "Old Name", "email": email,
            "password": "Old-Password-1!", "terms_accepted": True,
        }).status_code == 202

        # 2. Re-register with a NEW password updates the unverified account cleanly
        monkeypatch.setattr(auth_api, "deliver_otp", lambda _id, _k, code, purpose: sent_codes.append((purpose, code)))
        assert client.post("/api/auth/register", headers=_headers(client), json={
            "full_name": "New Name", "email": email,
            "password": "New-Password-2!", "terms_accepted": True,
        }).status_code == 202
        verify = client.post("/api/auth/verify-otp", headers=_headers(client), json={
            "identifier": email, "code": sent_codes[-1][1], "purpose": "register",
        })
        assert verify.status_code == 200
        assert verify.json()["user"]["full_name"] == "New Name"
        client.post("/api/auth/logout", headers=_headers(client, True)).raise_for_status()

        # 3. Attempting to register an already-verified email returns 409 Conflict instead of silent 202
        rereg_active = client.post("/api/auth/register", headers=_headers(client), json={
            "full_name": "Duplicate Attempt", "email": email,
            "password": "Another-Password-9!", "terms_accepted": True,
        })
        assert rereg_active.status_code == 409
        assert "already exists" in rereg_active.json()["detail"].lower()

        # 4. Direct sign-in works with the NEW password, not the old one
        assert client.post("/api/auth/login", headers=_headers(client), json={
            "identifier": email, "password": "Old-Password-1!", "remember_me": False,
        }).status_code == 401
        assert client.post("/api/auth/login", headers=_headers(client), json={
            "identifier": email, "password": "New-Password-2!", "remember_me": False,
        }).status_code == 200
        client.post("/api/auth/logout", headers=_headers(client, True)).raise_for_status()

        # 4. Trigger 7 more failed logins (total 8 with Old-Password-1! above) -> locked out (429), then reset password -> unlocked
        for _ in range(7):
            assert client.post("/api/auth/login", headers=_headers(client), json={
                "identifier": email, "password": "Wrong-Password!", "remember_me": False,
            }).status_code == 401
        assert client.post("/api/auth/login", headers=_headers(client), json={
            "identifier": email, "password": "New-Password-2!", "remember_me": False,
        }).status_code == 429

        client.post("/api/auth/forgot-password", headers=_headers(client), json={"identifier": email}).raise_for_status()
        client.post("/api/auth/reset-password", headers=_headers(client), json={
            "identifier": email, "code": sent_codes[-1][1], "new_password": "Reset-Password-3!",
        }).raise_for_status()
        assert client.post("/api/auth/login", headers=_headers(client), json={
            "identifier": email, "password": "Reset-Password-3!", "remember_me": False,
        }).status_code == 200

        db = SessionLocal()
        user_id = db.query(User.id).filter(User.normalized_email == email).scalar() or 0
        db.close()
    finally:
        db = SessionLocal()
        if user_id:
            db.query(User).filter(User.id == user_id).delete(synchronize_session=False)
        else:
            db.query(User).filter(User.normalized_email == email).delete(synchronize_session=False)
        db.commit()
        db.close()
        client.close()


def test_google_oauth_providers_and_callback_flow(monkeypatch):
    from urllib.parse import parse_qs, urlparse
    from backend.app.core.config import settings

    suffix = token_hex(6)
    gmail = f"farmer-{suffix}@gmail.com"
    client = TestClient(app)
    try:
        # 1. When Google client credentials are missing, /providers reports False and /google/login redirects safely
        monkeypatch.setattr(settings, "GOOGLE_CLIENT_ID", "")
        monkeypatch.setattr(settings, "GOOGLE_CLIENT_SECRET", "")
        prov = client.get("/api/auth/providers")
        assert prov.status_code == 200
        assert prov.json()["google_enabled"] is False

        unconf = client.get("/api/auth/google/login", follow_redirects=False)
        assert unconf.status_code == 302
        assert "oauth_error=google_not_configured" in unconf.headers["location"]

        # 2. When configured, /google/login redirects to Google with signed state + cookie
        monkeypatch.setattr(settings, "GOOGLE_CLIENT_ID", "test-google-client-id")
        monkeypatch.setattr(settings, "GOOGLE_CLIENT_SECRET", "test-google-client-secret")
        prov_on = client.get("/api/auth/providers")
        assert prov_on.status_code == 200
        assert prov_on.json()["google_enabled"] is True

        start = client.get("/api/auth/google/login?remember_me=true&next=/analysis", follow_redirects=False)
        assert start.status_code == 302
        loc = start.headers["location"]
        assert loc.startswith("https://accounts.google.com/o/oauth2/v2/auth?")
        query = parse_qs(urlparse(loc).query)
        state = query["state"][0]
        assert query["client_id"][0] == "test-google-client-id"
        assert client.cookies.get("soil_google_state")

        # 2b. Calling from a mismatched dev host (e.g. 127.0.0.1:3000) normalizes to callback host before setting state cookie
        mismatch_client = TestClient(app)
        try:
            norm = mismatch_client.get(
                "/api/auth/google/login?next=/dashboard",
                headers={"x-forwarded-host": "127.0.0.1:3000"},
                follow_redirects=False,
            )
            assert norm.status_code == 302
            assert norm.headers["location"].startswith("http://localhost:3000/api/auth/google/login?")
        finally:
            mismatch_client.close()

        # 3. Tampered state fails cleanly without valid cookie
        tamper_client = TestClient(app)
        try:
            bad_cb = tamper_client.get("/api/auth/google/callback?code=fake&state=tampered", follow_redirects=False)
            assert bad_cb.status_code == 302
            assert "oauth_error=google_state_mismatch" in bad_cb.headers["location"]
        finally:
            tamper_client.close()

        # 4. Valid Google callback provisions verified user and sets session cookies
        monkeypatch.setattr(
            auth_api,
            "_exchange_google_code",
            lambda code, redirect_uri: {
                "email": gmail,
                "email_verified": True,
                "name": "Ravi Kumar",
            },
        )
        ok_cb = client.get(
            f"/api/auth/google/callback?code=valid-code&state={state}",
            follow_redirects=False,
        )
        assert ok_cb.status_code == 302
        assert "google_complete=1" in ok_cb.headers["location"]
        assert "next=/analysis" in ok_cb.headers["location"]
        assert client.cookies.get("soil_access")

        me = client.get("/api/auth/me")
        assert me.status_code == 200
        assert me.json()["email"] == gmail
        assert me.json()["is_email_verified"] is True
        assert me.json()["full_name"] == "Ravi Kumar"

        # 5. Disabled user cannot bypass admin suspension via Google login
        db = SessionLocal()
        u = db.query(User).filter(User.normalized_email == gmail).one()
        u.is_active = False
        db.commit()
        db.close()

        client.cookies.clear()
        start2 = client.get("/api/auth/google/login", follow_redirects=False)
        state2 = parse_qs(urlparse(start2.headers["location"]).query)["state"][0]
        blocked_cb = client.get(
            f"/api/auth/google/callback?code=valid-code-2&state={state2}",
            follow_redirects=False,
        )
        assert blocked_cb.status_code == 302
        assert "oauth_error=account_disabled" in blocked_cb.headers["location"]
    finally:
        db = SessionLocal()
        db.query(User).filter(User.normalized_email == gmail).delete(synchronize_session=False)
        db.commit()
        db.close()
        client.close()


def test_cloud_database_url_and_frontend_cors_normalization():
    from backend.app.core.config import Settings

    s1 = Settings(
        DATABASE_URL="postgres://user:pass@dpg-host:5432/soil_ai_db",
        FRONTEND_URL="https://soilsense-ai.vercel.app/",
        APP_ENV="development",
    )
    assert s1.DATABASE_URL == "postgresql+psycopg://user:pass@dpg-host:5432/soil_ai_db"
    assert "https://soilsense-ai.vercel.app" in s1.cors_origin_list

    s2 = Settings(
        DATABASE_URL="postgresql://user:pass@neon-host/soil_ai_db?sslmode=require",
        FRONTEND_URL="https://soil-app.vercel.app",
        APP_ENV="development",
    )
    assert s2.DATABASE_URL == "postgresql+psycopg://user:pass@neon-host/soil_ai_db?sslmode=require"
