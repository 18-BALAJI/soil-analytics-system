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


def test_complete_farmer_journey_and_admin_rbac(monkeypatch):
    """Verify full 16-step farmer workflow (including edit, delete, gallery, logout/login) and admin RBAC."""
    sent_codes: list[tuple[str, str]] = []
    monkeypatch.setattr(auth_api, "deliver_otp", lambda _id, _kind, code, purpose: sent_codes.append((purpose, code)))
    monkeypatch.setattr(auth_api, "require_delivery_configured", lambda _kind: None)

    suffix = token_hex(6)
    farmer_email = f"farmer-{suffix}@example.test"
    admin_email = f"admin-{suffix}@example.test"
    password = "Farmer-Audit-Password-88!"

    farmer = TestClient(app, client=(f"10.88.{int(suffix[:2], 16)}.10", 12345))
    admin = TestClient(app, client=(f"10.88.{int(suffix[:2], 16)}.11", 12345))
    record_id: int | None = None
    image_id: int | None = None

    try:
        # 1-2. Register & verify OTP
        assert farmer.post(
            "/api/auth/register",
            headers=_headers(farmer),
            json={"full_name": "Ramesh Farmer", "email": farmer_email, "password": password, "terms_accepted": True},
        ).status_code == 202
        assert farmer.post(
            "/api/auth/verify-otp",
            headers=_headers(farmer),
            json={"identifier": farmer_email, "code": sent_codes[-1][1], "purpose": "register"},
        ).status_code == 200

        # 3. Logout and re-login (no OTP prompted on verified account)
        assert farmer.post("/api/auth/logout", headers=_headers(farmer, True)).status_code == 200
        assert farmer.get("/api/auth/me").status_code == 401
        login_res = farmer.post(
            "/api/auth/login",
            headers=_headers(farmer),
            json={"identifier": farmer_email, "password": password, "remember_me": False},
        )
        assert login_res.status_code == 200
        assert login_res.json().get("verification_required") is not True

        # 4. Dashboard summary & trends
        assert farmer.get("/api/soil-records/summary").status_code == 200
        assert farmer.get("/api/soil-records/trends").status_code == 200

        # 5-6. Evaluate + Save soil record
        payload = {
            "sample_code": f"FRM-{suffix}",
            "farm_field": "South Field",
            "nitrogen": 140,
            "phosphorus": 45,
            "potassium": 110,
            "ph": 6.8,
            "organic_matter": 3.5,
            "moisture": 24,
        }
        eval_res = farmer.post("/api/soil-records/evaluate", headers=_headers(farmer, True), json=payload)
        assert eval_res.status_code == 200
        assert eval_res.json()["overall_shi"] > 0

        ml_res = farmer.post(
            "/api/ml/nutrient-deficiency/predict",
            headers=_headers(farmer, True),
            json={k: payload[k] for k in ("nitrogen", "phosphorus", "potassium", "ph", "organic_matter", "moisture")},
        )
        assert ml_res.status_code == 200
        assert ml_res.json()["soil_fertility_prediction"]["available"] is True

        rec_res = farmer.post("/api/soil-records/", headers=_headers(farmer, True), json=payload)
        assert rec_res.status_code == 201
        record_id = rec_res.json()["id"]

        # 7. Upload soil image & attach to record
        buf = BytesIO()
        Image.new("RGB", (300, 300), (110, 82, 54)).save(buf, format="JPEG")
        buf.seek(0)
        up_res = farmer.post(
            f"/api/soil-images/upload?soil_id={record_id}",
            headers=_headers(farmer, True),
            files={"file": ("soil_sample.jpg", buf, "image/jpeg")},
        )
        assert up_res.status_code == 201
        image_id = up_res.json()["image_id"]

        # 8-11. Combined analysis, nutrient status, crops & fertilizer recommendations
        assess = farmer.get(f"/api/assessments/{record_id}")
        assert assess.status_code == 200
        adv = farmer.get(f"/api/soil-records/{record_id}/advisory")
        assert adv.status_code == 200
        adv_body = adv.json()
        assert adv_body["overall_shi"] >= 80
        assert len(adv_body["crops"]) >= 5
        assert "recommended_urea_kg_ha" in adv_body["fertilizer_recommendations"]

        # 12. PDF & CSV exports
        pdf = farmer.get(f"/api/soil-records/{record_id}/report.pdf")
        assert pdf.status_code == 200
        assert pdf.content.startswith(b"%PDF-1.")
        csv_res = farmer.get("/api/soil-records/export/csv")
        assert csv_res.status_code == 200
        assert payload["sample_code"].upper() in csv_res.text

        # 13-14. List, Edit, and Verify Gallery
        listed = farmer.get("/api/soil-records/").json()
        assert any(r["id"] == record_id for r in listed)
        edited = farmer.patch(
            f"/api/soil-records/{record_id}",
            headers=_headers(farmer, True),
            json={"farm_field": "Updated South Field", "ph": 7.0},
        )
        assert edited.status_code == 200
        assert edited.json()["farm_field"] == "Updated South Field"

        gallery = farmer.get("/api/soil-images/").json()
        assert any(img["image_id"] == image_id for img in gallery)
        assert farmer.get(f"/api/soil-images/{image_id}/file?variant=processed").status_code == 200
        assert farmer.get(f"/api/soil-images/{image_id}/visual-analysis").status_code == 200

        # 15. Delete image & record
        assert farmer.delete(f"/api/soil-images/{image_id}", headers=_headers(farmer, True)).status_code in (200, 204)
        image_id = None
        assert farmer.delete(f"/api/soil-records/{record_id}", headers=_headers(farmer, True)).status_code in (200, 204)
        record_id = None

        # 16. RBAC: Farmer blocked from admin console; Admin allowed
        assert farmer.get("/api/admin/users").status_code == 403

        assert admin.post(
            "/api/auth/register",
            headers=_headers(admin),
            json={"full_name": "Audit Admin", "email": admin_email, "password": password, "terms_accepted": True},
        ).status_code == 202
        assert admin.post(
            "/api/auth/verify-otp",
            headers=_headers(admin),
            json={"identifier": admin_email, "code": sent_codes[-1][1], "purpose": "register"},
        ).status_code == 200

        db = SessionLocal()
        try:
            from backend.app.models import Role
            admin_user = db.query(User).filter(User.normalized_email == admin_email).one()
            admin_role = db.query(Role).filter(Role.name == "ADMIN").one()
            admin_user.roles = [admin_role]
            db.commit()
        finally:
            db.close()

        assert admin.post("/api/auth/logout", headers=_headers(admin, True)).status_code == 200
        assert admin.post(
            "/api/auth/login",
            headers=_headers(admin),
            json={"identifier": admin_email, "password": password, "remember_me": False},
        ).status_code == 200
        admin_users = admin.get("/api/admin/users")
        assert admin_users.status_code == 200
        assert len(admin_users.json()["users"]) >= 2
    finally:
        if image_id is not None:
            farmer.delete(f"/api/soil-images/{image_id}", headers=_headers(farmer, True))
        if record_id is not None:
            farmer.delete(f"/api/soil-records/{record_id}", headers=_headers(farmer, True))
        db = SessionLocal()
        try:
            for em in (farmer_email, admin_email):
                u = db.query(User).filter(User.normalized_email == em).one_or_none()
                if u is not None:
                    for img in db.query(SoilImage).filter(SoilImage.owner_id == u.id).all():
                        db.delete(img)
                    for rec in db.query(SoilRecord).filter(SoilRecord.owner_id == u.id).all():
                        db.delete(rec)
                    db.delete(u)
            db.commit()
        finally:
            db.close()
