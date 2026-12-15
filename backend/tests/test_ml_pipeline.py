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
    fb = pred["rule_based_fallback"]
    assert fb["method"] == "rule_based_agronomic_fallback"
    assert fb["is_ml_prediction"] is False
    assert fb["unit"] == "mg/kg"
    assert fb["assessments"]["nitrogen_status"]["classification"] == "Sufficient"
    assert fb["assessments"]["phosphorus_status"]["classification"] == "Sufficient"
    assert fb["assessments"]["potassium_status"]["classification"] == "Sufficient"

    low_pred = predict_npk_deficiency(
        {
            "nitrogen": 55,
            "phosphorus": 14,
            "potassium": 295,
            "ph": 5.1,
            "organic_matter": 1.2,
            "moisture": 18,
        },
        artifacts_dir=tmp_path,
    )
    low_fb = low_pred["rule_based_fallback"]
    assert low_fb["ph_interaction_note"] is not None
    assert low_fb["assessments"]["nitrogen_status"]["classification"] == "Deficient"
    assert low_fb["assessments"]["phosphorus_status"]["classification"] == "Deficient"
    assert low_fb["assessments"]["potassium_status"]["classification"] == "Excessive"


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


def test_npk_regression_threshold_interpretation_and_isolated_pipeline(tmp_path):
    """Test LUCAS regression curation, spatial splitting, threshold interpretation, and OOD checks."""
    from backend.app.services.ml.npk_regressor import (
        REGRESSION_FEATURES,
        get_regression_status,
        interpret_npk_concentration,
        predict_npk_regression,
    )
    from scripts.curate_npk_lucas import curate_lucas_npk_dataset
    from scripts.train_npk_regression import train_regression_suite

    # Threshold boundaries (Path C)
    assert interpret_npk_concentration("nitrogen", 0.6)["status"] == "Deficient"
    assert interpret_npk_concentration("nitrogen", 1.8)["status"] == "Sufficient"
    assert interpret_npk_concentration("nitrogen", 3.2)["status"] == "Excessive"
    assert interpret_npk_concentration("phosphorus", 8.0, 6.0, 12.0)["boundary_uncertainty"] is True
    assert interpret_npk_concentration("potassium", 160.0)["status"] == "Sufficient"

    # Build a synthetic geospatial LUCAS-schema table ONLY in tmp_path to exercise code paths
    import numpy as np

    rng = np.random.default_rng(42)
    rows = []
    for i in range(180):
        om_g_kg = rng.uniform(5.0, 65.0)
        ph_val = rng.uniform(4.5, 8.2)
        clay = rng.uniform(5.0, 45.0)
        silt = rng.uniform(15.0, 50.0)
        sand = max(5.0, 100.0 - clay - silt)
        n_val = 0.2 + 0.08 * om_g_kg + rng.normal(0.0, 0.15)
        p_val = rng.uniform(4.0, 45.0)  # deliberately noisy / weakly correlated P
        k_val = 40.0 + 4.0 * clay + rng.normal(0.0, 20.0)
        rows.append(
            {
                "POINT_ID": 1000 + (i // 2),
                "Year": 2009 if i % 2 == 0 else 2018,
                "Latitude": 48.0 + rng.uniform(-2, 2),
                "Longitude": 10.0 + rng.uniform(-2, 2),
                "Elevation": rng.uniform(50, 500),
                "TMeanY": rng.uniform(7, 14),
                "PTotY": rng.uniform(500, 1100),
                "pH_H2O": ph_val,
                "OC": om_g_kg,
                "awc": rng.uniform(0.08, 0.18),
                "clay": clay,
                "silt": silt,
                "sand": sand,
                "coarse": rng.uniform(2, 20),
                "bulk_density": rng.uniform(1.0, 1.5),
                "CaCO3": rng.uniform(0, 50),
                "N": max(0.1, n_val),
                "P": p_val,
                "K": max(10.0, k_val),
            }
        )

    raw_csv = tmp_path / "raw_lucas_fixture.csv"
    curated_csv = tmp_path / "curated_lucas.csv"
    manifest_json = tmp_path / "lucas_manifest.json"
    pd.DataFrame(rows).to_csv(raw_csv, index=False)

    manifest = curate_lucas_npk_dataset(
        raw_csv_path=raw_csv,
        curated_csv_path=curated_csv,
        manifest_path=manifest_json,
        verify_checksum=False,
    )
    assert manifest["spatial_point_overlap_count"] == 0
    assert manifest["curated_rows"] == 180

    art_dir = tmp_path / "artifacts"
    res = train_regression_suite(curated_csv=curated_csv, artifacts_dir=art_dir, min_test_r2=0.35)
    assert "nitrogen" in res["metadata"]["active_models"]
    # Noisy uniform P must be withheld cleanly rather than activated
    assert "phosphorus" in res["metadata"]["withheld_targets"]

    status = get_regression_status(artifacts_dir=art_dir)
    assert status["available"] is True
    assert status["active_nutrients"]["nitrogen"] is True
    assert status["active_nutrients"]["phosphorus"] is False

    pred = predict_npk_regression(
        {"ph": 6.5, "organic_matter": 3.8},
        artifacts_dir=art_dir,
    )
    assert pred["available"] is True
    assert pred["ood_detected"] is True  # missing optional covariates flagged
    n_res = pred["nutrients"]["nitrogen"]
    assert n_res["available"] is True
    assert n_res["unit"] == "g/kg"
    assert n_res["prediction_interval_80pct"]["lower"] <= n_res["predicted_concentration"]
    assert pred["nutrients"]["phosphorus"]["available"] is False

    # Check API endpoint rejects impossible pH cleanly
    client = TestClient(app)
    bad = client.post("/api/ml/npk/predict-concentration", json={"ph": 16.0, "organic_matter": 2.5})
    assert bad.status_code == 422
    assert set(REGRESSION_FEATURES).issuperset({"ph", "organic_matter"})

    # Verify live trained LUCAS artifacts through public FastAPI endpoints
    live_status = client.get("/api/ml/status").json()
    assert live_status["available"] is False  # Path A direct classifier still NOT_TRAINED
    assert live_status["npk_regression"]["available"] is True
    assert live_status["npk_regression"]["active_nutrients"] == {
        "nitrogen": True,
        "phosphorus": False,
        "potassium": True,
    }

    reg_res = client.post(
        "/api/ml/npk/predict-concentration",
        json={"ph": 6.4, "organic_matter": 3.5, "clay": 22.0, "silt": 40.0, "sand": 38.0},
    )
    assert reg_res.status_code == 200
    reg_body = reg_res.json()
    assert reg_body["available"] is True
    assert reg_body["diagnostic_method"] == "ml_regression_plus_agronomic_threshold"
    assert reg_body["nutrients"]["nitrogen"]["available"] is True
    assert reg_body["nutrients"]["nitrogen"]["unit"] == "g/kg"
    assert reg_body["nutrients"]["phosphorus"]["available"] is False
    assert reg_body["nutrients"]["phosphorus"]["status"] == "REJECTED_LOW_GENERALIZATION"
    assert reg_body["nutrients"]["potassium"]["available"] is True
    assert reg_body["nutrients"]["potassium"]["unit"] == "mg/kg"
