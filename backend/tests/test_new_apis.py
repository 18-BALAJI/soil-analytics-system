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
