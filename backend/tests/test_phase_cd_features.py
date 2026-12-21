import json
from io import BytesIO
from pathlib import Path
from secrets import token_hex

from fastapi.testclient import TestClient
from PIL import Image

from backend.app.api import auth as auth_api
from backend.app.core.database import SessionLocal
from backend.app.main import app
from backend.app.models import SoilImage, SoilRecord, User
from backend.app.services.ml import (
    CNN_NOT_TRAINED_STATUS,
    FERTILITY_CLASSES,
    FERTILITY_FEATURES,
    FOLIAR_CLASSES,
    FOLIAR_NOT_TRAINED_STATUS,
    NOT_TRAINED_STATUS,
    PSD_CLASSES,
    explain_soil_fertility,
    generate_foliar_gradcam_overlay,
    generate_gradcam_overlay,
    get_cnn_status,
    get_fertility_status,
    get_foliar_cnn_status,
    predict_foliar_cnn,
    predict_soil_cnn,
    predict_soil_fertility,
    run_multimodal_fusion,
)
from backend.app.services.ml.cnn_foliar_classifier import FOLIAR_MANIFEST_PATH, load_foliar_splits
from backend.app.services.ml.cnn_soil_classifier import TEXTURE_SUPPLEMENT_MANIFEST_PATH, classify_psd_csv
from backend.app.services.storage import (
    delete_from_cloud_if_configured,
    get_storage_status,
    mirror_to_cloud_if_configured,
    retrieve_from_cloud_if_configured,
)


def _headers(client: TestClient, authenticated: bool = False) -> dict[str, str]:
    headers = {"Origin": "http://localhost:3000"}
    if authenticated:
        headers["X-CSRF-Token"] = client.cookies.get("soil_csrf", "")
    return headers


def test_psd_csv_classification_rules(tmp_path: Path):
    fine_csv = tmp_path / "fine.csv"
    fine_csv.write_text("diam,finer\n0.002,25\n0.063,62\n2.0,98\n", encoding="utf-8")
    assert classify_psd_csv(fine_csv) == "Fine-Grained (Silt/Clay)"

    med_csv = tmp_path / "med.csv"
    med_csv.write_text("diam,finer\n0.063,20\n0.5,55\n2.0,88\n", encoding="utf-8")
    assert classify_psd_csv(med_csv) == "Medium-Grained (Sand/Loam)"

    coarse_csv = tmp_path / "coarse.csv"
    coarse_csv.write_text("diam,finer\n0.063,8\n2.0,32\n16.0,100\n", encoding="utf-8")
    assert classify_psd_csv(coarse_csv) == "Coarse-Grained (Gravelly)"


def test_cnn_untrained_status_and_trained_gradcam(tmp_path: Path):
    untrained = get_cnn_status(artifacts_dir=tmp_path)
    assert untrained["available"] is False
    assert untrained["status"] == CNN_NOT_TRAINED_STATUS

    untrained_pred = predict_soil_cnn(tmp_path / "missing.jpg", artifacts_dir=tmp_path)
    assert untrained_pred["available"] is False
    assert untrained_pred["status"] == CNN_NOT_TRAINED_STATUS

    # Trained checkpoint smoke check against the real trained artifact directory
    trained = get_cnn_status()
    assert trained["available"] is True
    assert trained["backbone"] == "resnet18"

    sample_img = tmp_path / "soil_patch.jpg"
    Image.new("RGB", (240, 240), (130, 105, 78)).save(sample_img, format="JPEG")
    pred = predict_soil_cnn(sample_img)
    assert pred["available"] is True
    assert pred["prediction"] in PSD_CLASSES
    assert 0.0 <= pred["confidence"] <= 1.0
    assert abs(sum(pred["probabilities"].values()) - 1.0) < 0.02

    cam = generate_gradcam_overlay(sample_img)
    assert cam["available"] is True
    assert cam["method"] == "pytorch_grad_cam"
    assert cam["png_bytes"] is not None
    cam_img = Image.open(BytesIO(cam["png_bytes"]))
    assert cam_img.format == "PNG"
    assert cam_img.size == (224, 224)


def test_multimodal_fusion_preserves_model_separation(tmp_path: Path):
    sample_img = tmp_path / "dark_soil.png"
    Image.new("RGB", (240, 240), (45, 38, 30)).save(sample_img, format="PNG")

    structured = run_multimodal_fusion(
        {
            "nitrogen": 120.0,
            "phosphorus": 40.0,
            "potassium": 85.0,
            "ph": 6.5,
            "organic_matter": 1.0,
            "moisture": 22.0,
        },
        image_path=None,
    )
    assert structured["fusion_mode"] == "structured_only"
    assert structured["ml_npk_prediction"]["status"] == NOT_TRAINED_STATUS
    assert structured["cnn_soil_classification"] is None

    multimodal = run_multimodal_fusion(
        {
            "nitrogen": 120.0,
            "phosphorus": 40.0,
            "potassium": 85.0,
            "ph": 6.5,
            "organic_matter": 1.0,
            "moisture": 22.0,
        },
        image_path=sample_img,
    )
    assert multimodal["fusion_mode"] == "multimodal_with_imagery"
    assert multimodal["fusion_method"] == "deterministic_multimodal_orchestration"
    assert multimodal["method_attribution"]["ml_npk_prediction"] == "unavailable_with_rule_based_fallback"
    assert multimodal["visual_analysis"] is not None
    assert multimodal["cnn_soil_classification"]["available"] is True
    assert any("organic matter is low" in note for note in multimodal["cross_modal_notes"])

    leaf_img = tmp_path / "leaf.png"
    Image.new("RGB", (240, 240), (90, 150, 65)).save(leaf_img, format="PNG")
    foliar_fusion = run_multimodal_fusion(
        {
            "nitrogen": 140.0,
            "phosphorus": 40.0,
            "potassium": 95.0,
            "ph": 6.6,
            "organic_matter": 2.8,
            "moisture": 24.0,
        },
        image_path=sample_img,
        foliar_image_path=leaf_img,
    )
    assert foliar_fusion["foliar_npk_classification"] is not None
    assert foliar_fusion["foliar_npk_classification"]["available"] is True
    assert foliar_fusion["method_attribution"]["foliar_npk_classification"].startswith("trained_cnn_")


def test_cloud_storage_adapter_local_default(tmp_path: Path):
    status = get_storage_status()
    assert status["backend"] == "local"
    assert status["available"] is True

    test_file = tmp_path / "artifact.txt"
    test_file.write_text("ok", encoding="utf-8")
    mirrored = mirror_to_cloud_if_configured(test_file, "test/artifact.txt")
    assert mirrored["mirrored"] is False
    assert mirrored["backend"] == "local"
    assert retrieve_from_cloud_if_configured("test/artifact.txt", tmp_path / "missing.txt") is None
    deleted = delete_from_cloud_if_configured("test/artifact.txt")
    assert deleted["deleted"] is False
    assert deleted["backend"] == "local"


def test_ml_status_and_cnn_gradcam_api(monkeypatch):
    sent_codes: list[tuple[str, str]] = []
    monkeypatch.setattr(auth_api, "deliver_otp", lambda _id, _kind, code, purpose: sent_codes.append((purpose, code)))
    monkeypatch.setattr(auth_api, "require_delivery_configured", lambda _kind: None)

    suffix = token_hex(6)
    email = f"cnn-{suffix}@example.test"
    client = TestClient(app, client=(f"10.88.{int(suffix[:2], 16)}.1", 12345))

    status_res = client.get("/api/ml/status")
    assert status_res.status_code == 200
    status_body = status_res.json()
    assert status_body["cnn_soil_classifier"]["available"] is True
    assert status_body["storage"]["backend"] == "local"

    record_id = None
    try:
        reg = client.post(
            "/api/auth/register",
            headers=_headers(client),
            json={"full_name": "CNN Test", "email": email, "password": "Soil-Cnn-Test-99!", "terms_accepted": True},
        )
        assert reg.status_code == 202
        client.post(
            "/api/auth/verify-otp",
            headers=_headers(client),
            json={"identifier": email, "code": sent_codes[-1][1], "purpose": "register"},
        ).raise_for_status()

        img_buf = BytesIO()
        Image.new("RGB", (260, 260), (140, 112, 85)).save(img_buf, format="JPEG")
        img_buf.seek(0)

        assess = client.post(
            "/api/assessments/full",
            headers=_headers(client, True),
            data={
                "sample_code": f"CNN-{suffix}",
                "nitrogen": "115",
                "phosphorus": "40",
                "potassium": "90",
                "ph": "6.5",
                "organic_matter": "2.6",
                "moisture": "22",
            },
            files={"file": ("soil.jpg", img_buf, "image/jpeg")},
        )
        assert assess.status_code == 201
        body = assess.json()
        record_id = body["record"]["id"]
        image_id = body["image"]["image_id"]
        assert body["fusion_mode"] == "multimodal_with_imagery"
        assert body["cnn_soil_classification"]["available"] is True

        cnn_res = client.get(f"/api/soil-images/{image_id}/cnn-predict")
        assert cnn_res.status_code == 200
        assert cnn_res.json()["prediction"] in PSD_CLASSES

        cam_res = client.get(f"/api/soil-images/{image_id}/gradcam")
        assert cam_res.status_code == 200
        assert cam_res.headers["content-type"] == "image/png"
        assert cam_res.headers["x-explainability-method"] == "pytorch_grad_cam"

        fusion_res = client.post(
            "/api/ml/fusion/predict",
            headers=_headers(client, True),
            json={
                "nitrogen": 115,
                "phosphorus": 40,
                "potassium": 90,
                "ph": 6.5,
                "organic_matter": 2.6,
                "moisture": 22,
                "image_id": image_id,
            },
        )
        assert fusion_res.status_code == 200
        assert fusion_res.json()["cnn_soil_classification"]["available"] is True

        # Photo-only soil screening endpoint (no lab numbers required)
        img_screen_buf = BytesIO()
        Image.new("RGB", (260, 260), (132, 108, 84)).save(img_screen_buf, format="JPEG")
        img_screen_buf.seek(0)
        screen_res = client.post(
            "/api/assessments/image-screen",
            headers=_headers(client, True),
            files={"file": ("field_only.jpg", img_screen_buf, "image/jpeg")},
        )
        assert screen_res.status_code == 200
        screen_body = screen_res.json()
        assert screen_body["mode"] == "image_only_screening"
        assert screen_body["cnn_soil_classification"]["available"] is True
        assert screen_body["cnn_soil_classification"]["prediction"] in PSD_CLASSES
        assert screen_body["previews"]["corrected_data_url"].startswith("data:image/png;base64,")
        assert screen_body["previews"]["gradcam_data_url"].startswith("data:image/png;base64,")
    finally:
        if record_id is not None:
            client.delete(f"/api/soil-records/{record_id}", headers=_headers(client, True))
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


def test_soil_fertility_model_and_shap_tree_explainer():
    f_status = get_fertility_status()
    assert f_status["available"] is True
    assert f_status["status"] == "TRAINED"
    assert f_status["algorithm"] == "HistGradientBoostingClassifier"
    assert f_status["classes"] == FERTILITY_CLASSES

    sample = {
        "nitrogen": 140.0,
        "phosphorus": 38.0,
        "potassium": 210.0,
        "ph": 7.1,
        "organic_matter": 1.6,
        "moisture": 22.0,
    }
    pred = predict_soil_fertility(sample)
    assert pred["available"] is True
    assert pred["prediction"] in FERTILITY_CLASSES
    assert abs(sum(pred["probabilities"].values()) - 1.0) < 0.02

    exp = explain_soil_fertility(sample)
    assert exp["available"] is True
    assert exp["method"] == "shap_tree_explainer"
    assert exp["shap_version"]
    assert set(exp["explanation"]["shap_values"].keys()) == set(FERTILITY_FEATURES)
    assert any(abs(v) > 0 for v in exp["explanation"]["shap_values"].values())

    client = TestClient(app)
    status_body = client.get("/api/ml/status").json()
    assert status_body["soil_fertility_classifier"]["available"] is True
    assert status_body["available"] is False  # Per-nutrient NPK thresholds intentionally remain conservative

    fert_res = client.post("/api/ml/fertility/predict", json=sample)
    assert fert_res.status_code == 200
    assert fert_res.json()["prediction"] in FERTILITY_CLASSES

    explain_res = client.post("/api/ml/explain", json=sample)
    assert explain_res.status_code == 200
    exp_body = explain_res.json()
    assert exp_body["available"] is True
    assert exp_body["method"] == "shap_tree_explainer"
    assert exp_body["soil_fertility_explanation"]["predicted_class"] in FERTILITY_CLASSES


def test_soil_texture_supplement_manifest_and_fine_grained_recall():
    assert TEXTURE_SUPPLEMENT_MANIFEST_PATH.is_file()
    supp = json.loads(TEXTURE_SUPPLEMENT_MANIFEST_PATH.read_text(encoding="utf-8"))
    assert supp["total_images"] >= 200
    assert supp["class_counts"].get("Fine-Grained (Silt/Clay)", 0) >= 100

    cnn_status = get_cnn_status()
    assert cnn_status["available"] is True
    fine_report = cnn_status["test_metrics"]["classification_report"]["Fine-Grained (Silt/Clay)"]
    assert fine_report["support"] >= 15
    assert fine_report["recall"] >= 0.5


def test_multilingual_advisory_speak_all_16_languages():
    client = TestClient(app)
    expected_codes = {
        "en": "en-IN",
        "hi": "hi-IN",
        "kn": "kn-IN",
        "te": "te-IN",
        "ta": "ta-IN",
        "ml": "ml-IN",
        "mr": "mr-IN",
        "gu": "gu-IN",
        "bn": "bn-IN",
        "pa": "pa-IN",
        "or": "od-IN",
        "as": "as-IN",
        "ur": "ur-IN",
        "es": "es-ES",
        "fr": "fr-FR",
        "ar": "ar-SA",
    }
    for lang, bcp47 in expected_codes.items():
        res = client.post(
            "/api/advisory/speak",
            json={
                "nitrogen": 120,
                "phosphorus": 40,
                "potassium": 95,
                "ph": 6.5,
                "organic_matter": 2.5,
                "moisture": 22,
                "language": lang,
            },
        )
        assert res.status_code == 200
        body = res.json()
        assert body["language_code"] == bcp47
        assert isinstance(body["voice_lang_candidates"], list)
        assert len(body["voice_lang_candidates"]) >= 1
        assert len(body["text"]) > 25
        if lang != "en":
            # Ensure localized crops & ratings replace raw English placeholders
            assert "Excellent / High Fertility" not in body["text"]
            assert "Maize (Corn)" not in body["text"]

    assert client.post("/api/assessments/image-screen").status_code == 401


def test_foliar_manifest_and_splits_integrity():
    assert FOLIAR_MANIFEST_PATH.is_file()
    manifest = json.loads(FOLIAR_MANIFEST_PATH.read_text(encoding="utf-8"))
    assert manifest["total_images"] >= 400
    assert set(manifest["class_counts"].keys()) == set(FOLIAR_CLASSES)

    split_hashes: dict[str, set[str]] = {"train": set(), "validation": set(), "test": set()}
    for rec in manifest["records"]:
        if not rec.get("valid"):
            continue
        split_hashes[rec["split"]].add(rec["sha256"])

    assert split_hashes["train"].isdisjoint(split_hashes["validation"])
    assert split_hashes["train"].isdisjoint(split_hashes["test"])
    assert split_hashes["validation"].isdisjoint(split_hashes["test"])

    splits = load_foliar_splits()
    if splits["train"] or splits["test"]:
        assert len(splits["train"]) >= 250
        assert len(splits["validation"]) >= 50
        assert len(splits["test"]) >= 50


def test_foliar_cnn_untrained_fallback(tmp_path: Path):
    status = get_foliar_cnn_status(artifacts_dir=tmp_path)
    assert status["available"] is False
    assert status["status"] == FOLIAR_NOT_TRAINED_STATUS

    dummy_leaf = tmp_path / "leaf.jpg"
    Image.new("RGB", (180, 180), (48, 128, 52)).save(dummy_leaf, format="JPEG")
    pred = predict_foliar_cnn(dummy_leaf, artifacts_dir=tmp_path)
    assert pred["available"] is False
    assert pred["status"] == FOLIAR_NOT_TRAINED_STATUS

    cam = generate_foliar_gradcam_overlay(dummy_leaf, artifacts_dir=tmp_path)
    assert cam["available"] is False
    assert cam["method"] == "unavailable"


def test_foliar_cnn_prediction_gradcam_and_api(monkeypatch, tmp_path: Path):
    sent_codes: list[tuple[str, str]] = []
    monkeypatch.setattr(auth_api, "deliver_otp", lambda identifier, kind, code, purpose: sent_codes.append((purpose, code)))
    monkeypatch.setattr(auth_api, "require_delivery_configured", lambda _kind: None)

    status = get_foliar_cnn_status()
    assert status["available"] is True
    assert status["status"] == "TRAINED"
    assert status["classes"] == FOLIAR_CLASSES

    splits = load_foliar_splits()
    if splits["test"]:
        sample_leaf_path, _ = splits["test"][0]
    else:
        sample_leaf_path = tmp_path / "synthetic_ci_leaf.jpg"
        Image.new("RGB", (240, 240), (62, 145, 58)).save(sample_leaf_path, format="JPEG")
    pred = predict_foliar_cnn(sample_leaf_path)
    assert pred["available"] is True
    assert pred["prediction"] in FOLIAR_CLASSES
    assert pred["agronomic_guidance"] is not None
    assert abs(sum(pred["probabilities"].values()) - 1.0) < 0.02

    cam = generate_foliar_gradcam_overlay(sample_leaf_path)
    assert cam["available"] is True
    assert cam["method"] == "pytorch_grad_cam"
    assert cam["png_bytes"] is not None
    with Image.open(BytesIO(cam["png_bytes"])) as cam_img:
        assert cam_img.format == "PNG"
        assert cam_img.size == (224, 224)

    client = TestClient(app)
    ml_status_res = client.get("/api/ml/status")
    assert ml_status_res.status_code == 200
    assert ml_status_res.json()["foliar_npk_classifier"]["available"] is True

    suffix = token_hex(4)
    email = f"foliar-{suffix}@example.com"
    try:
        reg = client.post(
            "/api/auth/register",
            headers=_headers(client),
            json={"full_name": "Foliar Test", "email": email, "password": "Soil-Foliar-99!", "terms_accepted": True},
        )
        assert reg.status_code == 202
        client.post(
            "/api/auth/verify-otp",
            headers=_headers(client),
            json={"identifier": email, "code": sent_codes[-1][1], "purpose": "register"},
        ).raise_for_status()

        leaf_bytes = sample_leaf_path.read_bytes()
        screen_res = client.post(
            "/api/assessments/image-screen",
            headers=_headers(client, True),
            data={"target": "foliar"},
            files={"file": (sample_leaf_path.name, BytesIO(leaf_bytes), "image/jpeg")},
        )
        assert screen_res.status_code == 200
        body = screen_res.json()
        assert body["target"] == "foliar"
        assert body["cnn_soil_classification"] is None
        assert body["foliar_npk_classification"]["available"] is True
        assert body["foliar_npk_classification"]["prediction"] in FOLIAR_CLASSES
        assert body["foliar_npk_classification"]["agronomic_guidance"]["recommended_action"]
        assert body["previews"]["corrected_data_url"] is None
        assert body["previews"]["gradcam_data_url"].startswith("data:image/png;base64,")
    finally:
        db = SessionLocal()
        try:
            user = db.query(User).filter(User.normalized_email == email).one_or_none()
            if user is not None:
                db.delete(user)
                db.commit()
        finally:
            db.close()


def test_soil_fertility_model_and_shap_tree_explainer():
    f_status = get_fertility_status()
    assert f_status["available"] is True
    assert f_status["status"] == "TRAINED"
    assert f_status["algorithm"] == "HistGradientBoostingClassifier"
    assert f_status["classes"] == FERTILITY_CLASSES

    sample = {
        "nitrogen": 140.0,
        "phosphorus": 38.0,
        "potassium": 210.0,
        "ph": 7.1,
        "organic_matter": 1.6,
        "moisture": 22.0,
    }
    pred = predict_soil_fertility(sample)
    assert pred["available"] is True
    assert pred["prediction"] in FERTILITY_CLASSES
    assert abs(sum(pred["probabilities"].values()) - 1.0) < 0.02

    exp = explain_soil_fertility(sample)
    assert exp["available"] is True
    assert exp["method"] == "shap_tree_explainer"
    assert exp["shap_version"]
    assert set(exp["explanation"]["shap_values"].keys()) == set(FERTILITY_FEATURES)
    assert any(abs(v) > 0 for v in exp["explanation"]["shap_values"].values())

    client = TestClient(app)
    status_body = client.get("/api/ml/status").json()
    assert status_body["soil_fertility_classifier"]["available"] is True
    assert status_body["available"] is False  # Per-nutrient NPK thresholds intentionally remain conservative

    fert_res = client.post("/api/ml/fertility/predict", json=sample)
    assert fert_res.status_code == 200
    assert fert_res.json()["prediction"] in FERTILITY_CLASSES

    explain_res = client.post("/api/ml/explain", json=sample)
    assert explain_res.status_code == 200
    exp_body = explain_res.json()
    assert exp_body["available"] is True
    assert exp_body["method"] == "shap_tree_explainer"
    assert exp_body["soil_fertility_explanation"]["predicted_class"] in FERTILITY_CLASSES


def test_soil_texture_supplement_manifest_and_fine_grained_recall():
    assert TEXTURE_SUPPLEMENT_MANIFEST_PATH.is_file()
    supp = json.loads(TEXTURE_SUPPLEMENT_MANIFEST_PATH.read_text(encoding="utf-8"))
    assert supp["total_images"] >= 200
    assert supp["class_counts"].get("Fine-Grained (Silt/Clay)", 0) >= 100

    cnn_status = get_cnn_status()
    assert cnn_status["available"] is True
    fine_report = cnn_status["test_metrics"]["classification_report"]["Fine-Grained (Silt/Clay)"]
    assert fine_report["support"] >= 15
    assert fine_report["recall"] >= 0.5
