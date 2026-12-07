import json
from pathlib import Path

import pandas as pd
from fastapi.testclient import TestClient

from backend.app.main import app
from backend.app.services.ml.npk_classifier import (
    NOT_TRAINED_STATUS,
    get_ml_status,
    predict_npk_deficiency,
    train_npk_models,
)


def test_ml_status_and_predict_without_trained_model(tmp_path):
    status = get_ml_status(artifacts_dir=tmp_path)
    assert status["available"] is False
    assert status["status"] == NOT_TRAINED_STATUS
    assert status["model_version"] is None

    pred = predict_npk_deficiency(
        {
            "nitrogen": 120,
            "phosphorus": 40,
            "potassium": 80,
            "ph": 6.5,
            "organic_matter": 2.5,
            "moisture": 24,
        },
        artifacts_dir=tmp_path,
    )
    assert pred["available"] is False
    assert pred["status"] == NOT_TRAINED_STATUS
    assert pred["predictions"] is None


def test_ml_api_endpoints_handle_missing_model_gracefully():
    client = TestClient(app)
    status_res = client.get("/api/ml/status")
    assert status_res.status_code == 200
    status_body = status_res.json()
    assert status_body["available"] is False
    assert status_body["status"] == NOT_TRAINED_STATUS

    pred_res = client.post(
        "/api/ml/nutrient-deficiency/predict",
        json={
            "nitrogen": 120,
            "phosphorus": 40,
            "potassium": 80,
            "ph": 6.5,
            "organic_matter": 2.5,
            "moisture": 24,
        },
    )
    assert pred_res.status_code == 200
    pred_body = pred_res.json()
    assert pred_body["available"] is False
    assert pred_body["status"] == NOT_TRAINED_STATUS
    assert pred_body["predictions"] is None


def test_training_rejects_missing_or_insufficient_dataset(tmp_path):
    res_none = train_npk_models(dataset_path=None, artifacts_dir=tmp_path)
    assert res_none["available"] is False
    assert res_none["status"] == NOT_TRAINED_STATUS

    small_csv = tmp_path / "tiny.csv"
    pd.DataFrame(
        {
            "nitrogen": [50, 120],
            "phosphorus": [15, 45],
            "potassium": [30, 100],
            "ph": [5.5, 6.8],
            "organic_matter": [1.0, 3.0],
            "moisture": [15, 25],
            "nitrogen_status": ["Deficient", "Sufficient"],
            "phosphorus_status": ["Deficient", "Sufficient"],
            "potassium_status": ["Deficient", "Sufficient"],
        }
    ).to_csv(small_csv, index=False)

    res_small = train_npk_models(dataset_path=small_csv, artifacts_dir=tmp_path)
    assert res_small["available"] is False
    assert res_small["status"] == NOT_TRAINED_STATUS


def test_training_pipeline_artifacts_and_inference_isolated_fixture(tmp_path):
    """Verify full ML pipeline mechanics in an isolated tmp_path without touching production artifacts."""
    rows = []
    classes = ["Deficient", "Sufficient", "Excessive"]
    for i in range(60):
        c_idx = i % 3
        rows.append(
            {
                "sample_group": f"FIELD_{i // 3}",
                "nitrogen": [40.0, 140.0, 260.0][c_idx] + (i % 5),
                "phosphorus": [12.0, 45.0, 145.0][c_idx] + (i % 3),
                "potassium": [28.0, 110.0, 320.0][c_idx] + (i % 4),
                "ph": 6.5 if i % 7 != 0 else None,  # exercises SimpleImputer missing-value handling
                "organic_matter": 2.4,
                "moisture": 22.0,
                "nitrogen_status": classes[c_idx],
                "phosphorus_status": classes[c_idx],
                "potassium_status": classes[c_idx],
            }
        )
    csv_path = tmp_path / "fixture_lab.csv"
    pd.DataFrame(rows).to_csv(csv_path, index=False)

    meta = train_npk_models(
        dataset_path=csv_path,
        dataset_source="unit-test-isolated-fixture",
        dataset_license="test-only",
        group_col="sample_group",
        artifacts_dir=tmp_path,
        seed=42,
    )
    assert meta["available"] is True
    assert meta["status"] == "TRAINED"
    assert meta["sample_counts"]["grouped_split"] is True
    assert "nitrogen_status" in meta["evaluation_metrics"]
    assert "macro_f1" in meta["evaluation_metrics"]["nitrogen_status"]
    assert "balanced_accuracy" in meta["evaluation_metrics"]["nitrogen_status"]
    assert "confusion_matrix" in meta["evaluation_metrics"]["nitrogen_status"]
    assert "dummy_baseline" in meta

    pred = predict_npk_deficiency(
        {
            "nitrogen": 42,
            "phosphorus": 13,
            "potassium": 30,
            "ph": 6.4,
            "organic_matter": 2.1,
            "moisture": 20.0,
        },
        artifacts_dir=tmp_path,
    )
    assert pred["available"] is True
    assert pred["status"] == "TRAINED"
    assert pred["model_version"] == "1.0.0"
    for target in ("nitrogen_status", "phosphorus_status", "potassium_status"):
        assert pred["predictions"][target]["classification"] in classes
        assert abs(sum(pred["predictions"][target]["probabilities"].values()) - 1.0) < 1e-2


def test_curated_dataset_manifest_is_valid_and_leakage_free():
    manifest_path = Path("data/labels/dataset_manifest.json")
    assert manifest_path.is_file()
    data = json.loads(manifest_path.read_text(encoding="utf-8"))
    assert data["status"] == "curated"
    stats = data["statistics"]
    assert stats["total_images"] == 136
    assert stats["valid_images"] == 136
    assert stats["invalid_image_count"] == 0
    assert stats["sample_split_leakage_count"] == 0
    assert stats["missing_label_count"] == 1
