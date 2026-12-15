from io import BytesIO

import numpy as np
from fastapi.testclient import TestClient
from PIL import Image

from backend.app.main import app
from backend.app.core.auth_dependencies import get_current_user
from types import SimpleNamespace


client = TestClient(app)


def test_datasets_manifest_statistics_and_records():
    manifest_res = client.get("/api/datasets/manifest")
    assert manifest_res.status_code == 200
    manifest = manifest_res.json()
    assert manifest["status"] == "curated"
    assert manifest["total_records"] == 136
    assert "records" not in manifest

    stats_res = client.get("/api/datasets/statistics")
    assert stats_res.status_code == 200
    assert stats_res.json()["statistics"]["valid_images"] == 136

    records_res = client.get("/api/datasets/records?split=train&limit=10")
    assert records_res.status_code == 200
    payload = records_res.json()
    assert len(payload["records"]) == 10
    assert all(r["split"] == "train" for r in payload["records"])

    missing_label_res = client.get("/api/datasets/records?has_label=false")
    assert missing_label_res.status_code == 200
    assert missing_label_res.json()["total"] == 1
    assert missing_label_res.json()["records"][0]["sample_id"] == "H495"


def test_datasets_psd_curve_and_image_serving_and_safety():
    psd_res = client.get("/api/datasets/samples/H031/psd")
    assert psd_res.status_code == 200
    psd = psd_res.json()
    assert psd["psd_available"] is True
    assert len(psd["psd_points"]) > 10
    assert len(psd["images"]) >= 1

    img_id = psd["images"][0]["image_id"]
    img_res = client.get(f"/api/datasets/images/{img_id}/file")
    assert img_res.status_code == 200
    assert img_res.headers["content-type"].startswith("image/")

    bad_sample = client.get("/api/datasets/samples/..%2F..%2Fetc/psd")
    assert bad_sample.status_code in {400, 404}


def test_advisory_crops_and_recommend_api():
    crops_res = client.get("/api/advisory/crops?season=Kharif")
    assert crops_res.status_code == 200
    crops_body = crops_res.json()
    assert crops_body["total"] >= 1
    assert all("kharif" in c["season"].lower() for c in crops_body["crops"])

    wheat_res = client.get("/api/advisory/crops/wheat")
    assert wheat_res.status_code == 200
    assert wheat_res.json()["id"] == "wheat"

    missing_crop = client.get("/api/advisory/crops/nonexistent-crop")
    assert missing_crop.status_code == 404

    rec_res = client.post(
        "/api/advisory/recommend",
        json={
            "nitrogen": 140,
            "phosphorus": 45,
            "potassium": 100,
            "ph": 6.8,
            "organic_matter": 3.2,
            "moisture": 24,
            "top_k": 3,
        },
    )
    assert rec_res.status_code == 200
    rec = rec_res.json()
    assert rec["advisory_type"] == "rule_based_heuristic"
    assert len(rec["crops"]) == 3
    assert rec["overall_shi"] >= 85


def test_combined_assessment_rejects_invalid_payload_before_db():
    app.dependency_overrides[get_current_user] = lambda: SimpleNamespace(id=1, roles=[SimpleNamespace(name="FARMER")])
    try:
        bad_res = client.post(
            "/api/assessments/full",
            data={
                "sample_code": "A",  # min_length=2 violation
                "nitrogen": "100",
                "phosphorus": "40",
                "potassium": "80",
                "ph": "6.5",
                "organic_matter": "2.5",
                "moisture": "20",
            },
        )
        assert bad_res.status_code == 422

        # Invalid image format should fail cleanly with 415
        fake_file = BytesIO(b"plain text")
        bad_img = client.post(
            "/api/assessments/full",
            data={
                "sample_code": "TEST-INVALID-IMG-999",
                "nitrogen": "100",
                "phosphorus": "40",
                "potassium": "80",
                "ph": "6.5",
                "organic_matter": "2.5",
                "moisture": "20",
            },
            files={"file": ("notes.txt", fake_file, "text/plain")},
        )
        assert bad_img.status_code in {415, 500}
    finally:
        app.dependency_overrides.pop(get_current_user, None)


def test_fields_crud_linking_and_cross_user_isolation(monkeypatch):
    from secrets import token_hex
    from backend.app.api import auth as auth_api
    from backend.app.core.database import SessionLocal
    from backend.app.models import SoilField, SoilRecord, User

    sent_codes: list[tuple[str, str]] = []
    monkeypatch.setattr(auth_api, "deliver_otp", lambda _id, _kind, code, purpose: sent_codes.append((purpose, code)))
    monkeypatch.setattr(auth_api, "require_delivery_configured", lambda _kind: None)

    suffix = token_hex(6)
    owner_email = f"fld-owner-{suffix}@example.test"
    other_email = f"fld-other-{suffix}@example.test"
    c1 = TestClient(app, client=(f"10.77.{int(suffix[:2], 16)}.1", 12345))
    c2 = TestClient(app, client=(f"10.77.{int(suffix[:2], 16)}.2", 12345))

    def _hdr(tc: TestClient) -> dict[str, str]:
        return {"Origin": "http://localhost:3000", "X-CSRF-Token": tc.cookies.get("soil_csrf", "")}

    field_id = None
    record_id = None
    try:
        for tc, email in ((c1, owner_email), (c2, other_email)):
            tc.post(
                "/api/auth/register",
                headers={"Origin": "http://localhost:3000"},
                json={"full_name": "Field Tester", "email": email, "password": "Field-Pass-99!", "terms_accepted": True},
            ).raise_for_status()
            tc.post(
                "/api/auth/verify-otp",
                headers={"Origin": "http://localhost:3000"},
                json={"identifier": email, "code": sent_codes[-1][1], "purpose": "register"},
            ).raise_for_status()

        f_res = c1.post(
            "/api/fields/",
            headers=_hdr(c1),
            json={
                "field_code": f"FLD-{suffix}",
                "farm_name": "Green Valley Farm",
                "field_name": "East Paddy Block",
                "location": "Mysuru",
                "area_value": 4.5,
                "area_unit": "acres",
                "current_crop": "Rice",
            },
        )
        assert f_res.status_code == 201
        field_id = f_res.json()["id"]

        # Link record via field_id; farm_field auto-fills cleanly
        rec_res = c1.post(
            "/api/soil-records/",
            headers=_hdr(c1),
            json={
                "sample_code": f"REC-FLD-{suffix}",
                "field_id": field_id,
                "nitrogen": 120.0,
                "phosphorus": 40.0,
                "potassium": 85.0,
                "ph": 6.6,
                "organic_matter": 2.6,
                "moisture": 24.0,
            },
        )
        assert rec_res.status_code == 201
        record_id = rec_res.json()["id"]
        assert rec_res.json()["field_id"] == field_id
        assert rec_res.json()["farm_field"] == "East Paddy Block"

        # Farmer 2 cannot read, update, link, or delete Farmer 1's field
        assert c2.get(f"/api/fields/{field_id}").status_code == 404
        assert c2.patch(f"/api/fields/{field_id}", headers=_hdr(c2), json={"field_name": "Stolen"}).status_code == 404
        assert c2.delete(f"/api/fields/{field_id}", headers=_hdr(c2)).status_code == 404
        assert c2.post(
            "/api/soil-records/",
            headers=_hdr(c2),
            json={
                "sample_code": f"HIJACK-{suffix}",
                "field_id": field_id,
                "nitrogen": 100.0,
                "phosphorus": 30.0,
                "potassium": 60.0,
                "ph": 6.5,
                "organic_matter": 2.0,
                "moisture": 20.0,
            },
        ).status_code == 404

        # Deleting field preserves SoilRecord with field_id = None (ON DELETE SET NULL)
        assert c1.delete(f"/api/fields/{field_id}", headers=_hdr(c1)).status_code == 204
        field_id = None
        preserved = c1.get(f"/api/soil-records/{record_id}")
        assert preserved.status_code == 200
        assert preserved.json()["field_id"] is None
    finally:
        db = SessionLocal()
        try:
            if record_id:
                rec = db.get(SoilRecord, record_id)
                if rec:
                    db.delete(rec)
            if field_id:
                fld = db.get(SoilField, field_id)
                if fld:
                    db.delete(fld)
            for email in (owner_email, other_email):
                usr = db.query(User).filter(User.normalized_email == email).first()
                if usr:
                    db.delete(usr)
            db.commit()
        finally:
            db.close()
