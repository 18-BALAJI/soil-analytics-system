from datetime import datetime, timedelta, timezone
from io import BytesIO
from types import SimpleNamespace

import pandas as pd
from fastapi.testclient import TestClient
from PIL import Image

from backend.app.main import app
from backend.app.services.ml import (
    NOT_TRAINED_STATUS,
    explain_npk_prediction,
    generate_soil_saliency_heatmap,
    train_npk_models,
)
from backend.app.services.reporting import generate_soil_health_pdf
from backend.app.services.soil_advisory import (
    analyze_soil_degradation_trends,
    evaluate_soil_health,
)
from backend.app.services.voice import build_localized_advisory_text


client = TestClient(app)


def test_pdf_soil_health_report_generation():
    record = {
        "id": 1,
        "sample_code": "PDF-TEST-01",
        "farm_field": "North Plot",
        "nitrogen": 90.0,
        "phosphorus": 32.0,
        "potassium": 60.0,
        "ph": 6.6,
        "organic_matter": 2.9,
        "moisture": 24.0,
    }
    advisory = evaluate_soil_health(90.0, 32.0, 60.0, 6.6, 2.9, 24.0)
    sched = advisory["fertilizer_recommendations"]["application_schedule"]
    assert len(sched) == 3
    assert abs(sum(s["urea_kg_ha"] for s in sched) - advisory["fertilizer_recommendations"]["recommended_urea_kg_ha"]) < 0.2

    pdf_bytes = generate_soil_health_pdf(
        record=record,
        advisory=advisory,
        ml_prediction={"available": False, "status": NOT_TRAINED_STATUS},
        soil_fertility={"available": True, "algorithm": "HistGradientBoostingClassifier", "model_version": "1.0.0", "prediction": "Low Fertility", "confidence": 0.91},
        fertility_shap={"explanation": {"top_drivers": [{"feature": "nitrogen", "shap_value": 1.25}]}},
        cnn_classification={"available": True, "backbone": "resnet18", "model_version": "1.0.0", "prediction": "Medium-Grained (Sand/Loam)", "confidence": 0.87},
    )
    assert pdf_bytes.startswith(b"%PDF-1.")
    assert len(pdf_bytes) > 1500

    health = client.get("/api/health")
    assert health.status_code == 200
    health_body = health.json()
    assert health_body["database"] == "connected"
    assert health_body["cnn_classifier"]["available"] is True
    assert health_body["foliar_npk_classifier"]["available"] is True
    assert health_body["soil_fertility_classifier"]["available"] is True


def test_soil_degradation_trend_predictor():
    now = datetime.now(timezone.utc)
    samples = [
        SimpleNamespace(
            id=1,
            sample_code="S1",
            farm_field="Plot A",
            created_at=now - timedelta(days=90),
            nitrogen=130.0,
            phosphorus=48.0,
            potassium=110.0,
            ph=6.5,
            organic_matter=2.8,
            moisture=25.0,
        ),
        SimpleNamespace(
            id=2,
            sample_code="S2",
            farm_field="Plot A",
            created_at=now - timedelta(days=45),
            nitrogen=95.0,
            phosphorus=34.0,
            potassium=85.0,
            ph=5.9,
            organic_matter=2.0,
            moisture=21.0,
        ),
        SimpleNamespace(
            id=3,
            sample_code="S3",
            farm_field="Plot A",
            created_at=now,
            nitrogen=65.0,
            phosphorus=22.0,
            potassium=60.0,
            ph=5.4,
            organic_matter=1.3,
            moisture=18.0,
        ),
    ]
    report = analyze_soil_degradation_trends(samples, farm_field="Plot A")
    assert report["sample_count"] == 3
    assert report["model_type"] == "ols_chronological_heuristic"
    assert report["time_axis_mode"] == "elapsed_sampling_days"
    assert report["observation_span_days"] == 90.0
    assert report["shi_trend"]["delta_shi"] < 0
    assert report["trends"]["nitrogen"]["slope_per_30_days"] < 0
    assert 0.0 <= report["trends"]["nitrogen"]["r2"] <= 1.0
    assert report["degradation_risk_index"] >= 60.0
    assert report["risk_level"] == "High Degradation Risk"
    assert report["trends"]["nitrogen"]["direction"] == "declining"
    assert report["trends"]["organic_matter"]["direction"] == "declining"
    assert len(report["recommendations"]) >= 2
    assert len(report["limitations"]) >= 1


def test_sarvam_speak_endpoint_and_regional_scripts():
    for lang in ("en", "hi", "kn"):
        script = build_localized_advisory_text(
            language=lang,
            overall_shi=88.0,
            rating="Excellent",
            ph=6.7,
            nitrogen=135.0,
            phosphorus=45.0,
            potassium=100.0,
            top_crop="Wheat",
            urea_kg_ha=10.0,
            dap_kg_ha=10.0,
            mop_kg_ha=0.0,
        )
        assert len(script) > 20

    res = client.post(
        "/api/advisory/speak",
        json={
            "nitrogen": 135,
            "phosphorus": 45,
            "potassium": 100,
            "ph": 6.7,
            "organic_matter": 3.0,
            "moisture": 24,
            "language": "kn",
        },
    )
    assert res.status_code == 200
    body = res.json()
    assert body["language"] == "kn"
    assert body["language_code"] == "kn-IN"
    assert body["provider"] in {"browser_tts_fallback", "sarvam_ai"}
    assert len(body["text"]) > 20


def test_ml_explain_and_saliency_heatmap(tmp_path):
    # Isolated untrained directory still handles missing trained model gracefully
    untrained = explain_npk_prediction(
        {
            "nitrogen": 120,
            "phosphorus": 40,
            "potassium": 80,
            "ph": 6.5,
            "organic_matter": 2.5,
            "moisture": 22,
        },
        artifacts_dir=tmp_path,
    )
    assert untrained["available"] is False
    assert untrained["status"] == NOT_TRAINED_STATUS

    # Production API returns active TreeSHAP attributions for the trained Soil Fertility model
    res = client.post(
        "/api/ml/explain",
        json={
            "nitrogen": 120,
            "phosphorus": 40,
            "potassium": 80,
            "ph": 6.5,
            "organic_matter": 2.5,
            "moisture": 22,
        },
    )
    assert res.status_code == 200
    body = res.json()
    assert body["available"] is True
    assert body["method"] == "shap_tree_explainer"
    assert body["soil_fertility_explanation"]["predicted_class"] in {
        "Low Fertility",
        "Medium Fertility",
        "High Fertility",
    }
    assert body["npk_status"] == NOT_TRAINED_STATUS

    # Isolated fixture verification for explain_npk_prediction
    rows = []
    classes = ["Deficient", "Sufficient", "Excessive"]
    for i in range(60):
        c_idx = i % 3
        rows.append(
            {
                "sample_group": f"G_{i // 3}",
                "nitrogen": [40.0, 140.0, 260.0][c_idx] + (i % 5),
                "phosphorus": [12.0, 45.0, 145.0][c_idx] + (i % 3),
                "potassium": [28.0, 110.0, 320.0][c_idx] + (i % 4),
                "ph": 6.5,
                "organic_matter": 2.4,
                "moisture": 22.0,
                "nitrogen_status": classes[c_idx],
                "phosphorus_status": classes[c_idx],
                "potassium_status": classes[c_idx],
            }
        )
    csv_path = tmp_path / "explain_fixture.csv"
    pd.DataFrame(rows).to_csv(csv_path, index=False)
    train_npk_models(dataset_path=csv_path, group_col="sample_group", artifacts_dir=tmp_path)

    exp = explain_npk_prediction(
        {
            "nitrogen": 42,
            "phosphorus": 13,
            "potassium": 30,
            "ph": 6.4,
            "organic_matter": 2.1,
            "moisture": 20,
        },
        artifacts_dir=tmp_path,
    )
    assert exp["available"] is True
    assert len(exp["explanations"]["nitrogen_status"]["top_drivers"]) == 3

    # Visual saliency heatmap PNG verification
    img_path = tmp_path / "soil_sample.png"
    Image.new("RGB", (300, 300), (110, 75, 45)).save(img_path)
    png_bytes = generate_soil_saliency_heatmap(img_path)
    out_img = Image.open(BytesIO(png_bytes))
    assert out_img.format == "PNG"
    assert out_img.size == (224, 224)
