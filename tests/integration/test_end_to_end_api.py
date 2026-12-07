"""End-to-End Integration Test Suite across Auth, Records, Images, CNN, Advisory, PDF, Voice & Fusion."""

from io import BytesIO
from secrets import token_hex

from fastapi.testclient import TestClient
from PIL import Image

from backend.app.api import auth as auth_api
from backend.app.core.database import SessionLocal
from backend.app.main import app
from backend.app.models import SoilImage, SoilRecord, User


def _headers(client: TestClient, authenticated: bool = False) -> dict[str, str]:
    headers = {"Origin": "http://localhost:3000"}
    if authenticated:
        headers["X-CSRF-Token"] = client.cookies.get("soil_csrf", "")
    return headers


def test_end_to_end_soil_diagnostic_pipeline(monkeypatch):
    sent_codes: list[tuple[str, str]] = []
    monkeypatch.setattr(auth_api, "deliver_otp", lambda _id, _kind, code, purpose: sent_codes.append((purpose, code)))
    monkeypatch.setattr(auth_api, "require_delivery_configured", lambda _kind: None)

    suffix = token_hex(6)
    email = f"e2e-{suffix}@example.test"
    client = TestClient(app, client=(f"10.77.{int(suffix[:2], 16)}.5", 12345))
    created_record_ids: list[int] = []

    try:
        # 1. Health check
        health = client.get("/api/health")
        assert health.status_code == 200
        assert health.json()["database"] == "connected"

        # 2. Register + Verify OTP
        reg = client.post(
            "/api/auth/register",
            headers=_headers(client),
            json={
                "full_name": "E2E Agronomist",
                "email": email,
                "password": "Soil-E2E-Password-99!",
                "terms_accepted": True,
            },
        )
        assert reg.status_code == 202
        verify = client.post(
            "/api/auth/verify-otp",
            headers=_headers(client),
            json={"identifier": email, "code": sent_codes[-1][1], "purpose": "register"},
        )
        assert verify.status_code == 200
        assert client.get("/api/auth/me").status_code == 200

        # 3. Create 2 soil records (one with uploaded soil image via full assessment)
        img_buf = BytesIO()
        Image.new("RGB", (320, 240), (118, 92, 68)).save(img_buf, format="JPEG")
        img_buf.seek(0)

        full = client.post(
            "/api/assessments/full",
            headers=_headers(client, True),
            data={
                "sample_code": f"E2E-{suffix}-1",
                "farm_field": f"E2E-Plot-{suffix}",
                "nitrogen": "125",
                "phosphorus": "42",
                "potassium": "95",
                "ph": "6.5",
                "organic_matter": "2.9",
                "moisture": "24",
            },
            files={"file": ("field.jpg", img_buf, "image/jpeg")},
        )
        assert full.status_code == 201
        full_body = full.json()
        rec1_id = full_body["record"]["id"]
        img1_id = full_body["image"]["image_id"]
        created_record_ids.append(rec1_id)

        second = client.post(
            "/api/soil-records/",
            headers=_headers(client, True),
            json={
                "sample_code": f"E2E-{suffix}-2",
                "farm_field": f"E2E-Plot-{suffix}",
                "nitrogen": "92",
                "phosphorus": "34",
                "potassium": "78",
                "ph": "6.0",
                "organic_matter": "2.1",
                "moisture": "20",
            },
        )
        assert second.status_code == 201
        created_record_ids.append(second.json()["id"])

        # 4. Trends, PDF Report, Voice Advisory, CNN & Grad-CAM
        trends = client.get(f"/api/soil-records/trends?farm_field=E2E-Plot-{suffix}")
        assert trends.status_code == 200
        assert trends.json()["sample_count"] == 2
        assert trends.json()["degradation_risk_index"] is not None

        pdf = client.get(f"/api/soil-records/{rec1_id}/report.pdf")
        assert pdf.status_code == 200
        assert pdf.headers["content-type"] == "application/pdf"
        assert pdf.content.startswith(b"%PDF-1.")

        speak = client.post(
            "/api/advisory/speak",
            headers=_headers(client, True),
            json={
                "nitrogen": 92,
                "phosphorus": 34,
                "potassium": 78,
                "ph": 6.0,
                "organic_matter": 2.1,
                "moisture": 20,
                "language": "kn",
            },
        )
        assert speak.status_code == 200
        assert speak.json()["language"] == "kn"
        assert len(speak.json()["text"]) > 15

        retrieved_full = client.get(f"/api/assessments/{rec1_id}")
        assert retrieved_full.status_code == 200
        assert retrieved_full.json()["cnn_soil_classification"]["available"] is True

        cam = client.get(f"/api/soil-images/{img1_id}/gradcam")
        assert cam.status_code == 200
        assert cam.headers["content-type"] == "image/png"
    finally:
        for rid in created_record_ids:
            client.delete(f"/api/soil-records/{rid}", headers=_headers(client, True))
        db = SessionLocal()
        try:
            user = db.query(User).filter(User.normalized_email == email).one_or_none()
            if user is not None:
                for img in db.query(SoilImage).filter(SoilImage.owner_id == user.id).all():
                    db.delete(img)
                for rec in db.query(SoilRecord).filter(SoilRecord.owner_id == user.id).all():
                    db.delete(rec)
                db.delete(user)
                db.commit()
        finally:
            db.close()
