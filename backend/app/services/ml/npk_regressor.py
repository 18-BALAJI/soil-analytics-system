"""Laboratory NPK Concentration Regression & Threshold Interpretation (Path B + Path C).

Trained strictly on verified open-source laboratory soil measurements (e.g., LUCAS
Topsoil Survey CC-BY-4.0, Zenodo 22845926) without using the predicted nutrient
itself as an input predictor (zero target leakage).

Separately tracks:
1. Per-nutrient concentration regression models (`nitrogen_model.joblib`,
   `phosphorus_model.joblib`, `potassium_model.joblib`), created ONLY for targets
   passing spatial cross-validation generalization gates.
2. Quantile uncertainty bounds (`q10`, `q90`) + Out-of-Distribution (OOD) checks.
3. Independently documented method-specific agronomic thresholds (ISO 11261 Total N,
   ISO 11263 Olsen P, Extractable K) — explicitly labeled as regression + threshold
   interpretation rather than direct classification.
"""

from __future__ import annotations

import json
import logging
from pathlib import Path
from typing import Any

import joblib
import numpy as np

logger = logging.getLogger(__name__)

PROJECT_ROOT = Path(__file__).resolve().parents[4]
ARTIFACTS_DIR = PROJECT_ROOT / "backend" / "app" / "ml_artifacts" / "npk_classifier"

MODEL_FILES = {
    "nitrogen": "nitrogen_model.joblib",
    "phosphorus": "phosphorus_model.joblib",
    "potassium": "potassium_model.joblib",
}

METADATA_FILE = "npk_model_metadata.json"
FEATURE_SCHEMA_FILE = "feature_schema.json"
TRAINING_METRICS_FILE = "training_metrics.json"
THRESHOLD_REFERENCE_FILE = "threshold_reference.json"

REGRESSION_FEATURES = [
    "ph",
    "organic_matter",
    "awc",
    "clay",
    "silt",
    "sand",
    "coarse",
    "bulk_density",
    "caco3",
    "elevation",
    "tmean_y",
    "ptot_y",
]

NUTRIENT_SPECS = {
    "nitrogen": {
        "target_col": "nitrogen_g_kg",
        "unit": "g/kg",
        "lab_method": "ISO 11261 modified Kjeldahl Total Nitrogen",
        "thresholds": {"deficient_below": 1.0, "sufficient_max": 2.5},
        "threshold_basis": "JRC LUCAS Topsoil Survey Total N baseline (Tóth et al. 2013, EUR 26102 EN)",
        "method_note": (
            "Predicts Total Soil Nitrogen (g/kg, organic + mineral reserve), which differs from "
            "alkaline KMnO4 mineralizable available N (mg/kg) used on Indian Soil Health Cards."
        ),
    },
    "phosphorus": {
        "target_col": "phosphorus_mg_kg",
        "unit": "mg/kg",
        "lab_method": "ISO 11263 Olsen sodium bicarbonate extractable P",
        "thresholds": {"deficient_below": 10.0, "sufficient_max": 30.0},
        "threshold_basis": "Tóth et al. (2014) European cropland Olsen P evaluation & AHDB RB209 P Index",
        "method_note": (
            "Predicts Olsen bicarbonate-extractable P (mg/kg). Not directly interchangeable with Bray-1 or Mehlich-3 P."
        ),
    },
    "potassium": {
        "target_col": "potassium_mg_kg",
        "unit": "mg/kg",
        "lab_method": "Extractable Potassium (ammonium acetate / LUCAS protocol)",
        "thresholds": {"deficient_below": 100.0, "sufficient_max": 250.0},
        "threshold_basis": "Tóth et al. (2014) LUCAS extractable K evaluation & AHDB RB209 / FAO benchmarks",
        "method_note": "Predicts exchangeable K (mg/kg); optimal critical threshold varies with clay CEC.",
    },
}


def get_threshold_reference() -> dict[str, Any]:
    """Return independently documented agronomic threshold reference table."""
    return {
        nutrient: {
            "unit": spec["unit"],
            "lab_method": spec["lab_method"],
            "thresholds": spec["thresholds"],
            "classes": ["Deficient", "Sufficient", "Excessive"],
            "source_basis": spec["threshold_basis"],
            "applicability_note": spec["method_note"],
        }
        for nutrient, spec in NUTRIENT_SPECS.items()
    }


def interpret_npk_concentration(
    nutrient: str,
    value: float,
    lower_bound: float | None = None,
    upper_bound: float | None = None,
) -> dict[str, Any]:
    """Map an ML-predicted concentration onto independently documented agronomic status bins."""
    spec = NUTRIENT_SPECS[nutrient]
    lo = float(spec["thresholds"]["deficient_below"])
    hi = float(spec["thresholds"]["sufficient_max"])

    if value < lo:
        status = "Deficient"
    elif value <= hi:
        status = "Sufficient"
    else:
        status = "Excessive"

    # Interval boundary ambiguity check: does the 80% PI cross a status cutoff?
    crosses_boundary = False
    if lower_bound is not None and upper_bound is not None:
        for cutoff in (lo, hi):
            if lower_bound < cutoff <= upper_bound:
                crosses_boundary = True
                break

    return {
        "status": status,
        "status_source": "documented_agronomic_threshold",
        "unit": spec["unit"],
        "thresholds": spec["thresholds"],
        "threshold_basis": spec["threshold_basis"],
        "boundary_uncertainty": crosses_boundary,
    }


def _load_json(path: Path) -> dict[str, Any]:
    if not path.is_file():
        return {}
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except Exception:
        return {}


def get_regression_status(artifacts_dir: Path = ARTIFACTS_DIR) -> dict[str, Any]:
    """Return status, available per-nutrient regressors, and validation metrics."""
    meta = _load_json(artifacts_dir / METADATA_FILE)
    metrics = _load_json(artifacts_dir / TRAINING_METRICS_FILE)
    active_nutrients = {
        nutrient: (artifacts_dir / fname).is_file()
        for nutrient, fname in MODEL_FILES.items()
    }
    any_available = any(active_nutrients.values())

    if not any_available:
        return {
            "available": False,
            "status": "NOT_TRAINED: NO_VALIDATED_REGRESSION_ARTIFACTS",
            "method": "ml_regression_plus_agronomic_threshold",
            "active_nutrients": active_nutrients,
            "targets": list(NUTRIENT_SPECS.keys()),
            "model_version": None,
            "evaluation_metrics": metrics or None,
        }

    return {
        "available": True,
        "status": "TRAINED_REGRESSION",
        "method": "ml_regression_plus_agronomic_threshold",
        "model_version": meta.get("model_version", "1.0.0"),
        "algorithm": meta.get("primary_algorithm", "HistGradientBoostingRegressor"),
        "dataset_source": meta.get("dataset_source"),
        "dataset_license": meta.get("dataset_license"),
        "trained_at": meta.get("trained_at"),
        "active_nutrients": active_nutrients,
        "targets": [k for k, ok in active_nutrients.items() if ok],
        "feature_columns": meta.get("feature_columns", REGRESSION_FEATURES),
        "evaluation_metrics": metrics.get("targets") if metrics else None,
        "rejected_targets": metrics.get("rejected_targets") if metrics else None,
    }


def _prepare_inference_row(
    features: dict[str, Any],
    feature_columns: list[str],
    feature_schema: dict[str, Any],
) -> tuple[pd.DataFrame, list[str], list[str]]:
    """Build single-row inference frame while checking missing covariates & OOD bounds."""
    import pandas as pd

    row: dict[str, float] = {}
    missing_optional: list[str] = []
    ood_warnings: list[str] = []

    ranges = feature_schema.get("feature_quantiles", {})
    bounds = {
        "ph": (0.0, 14.0),
        "organic_matter": (0.0, 100.0),
        "awc": (0.0, 1.0),
        "clay": (0.0, 100.0),
        "silt": (0.0, 100.0),
        "sand": (0.0, 100.0),
        "coarse": (0.0, 100.0),
        "bulk_density": (0.05, 2.65),
        "caco3": (0.0, 1000.0),
        "elevation": (-400.0, 6000.0),
        "tmean_y": (-30.0, 45.0),
        "ptot_y": (0.0, 12000.0),
    }

    for col in feature_columns:
        raw = features.get(col)
        if raw is None or (isinstance(raw, float) and np.isnan(raw)):
            row[col] = np.nan
            if col not in {"ph", "organic_matter"}:
                missing_optional.append(col)
            continue
        val = float(raw)
        if not np.isfinite(val):
            raise ValueError(f"Feature '{col}' must be a finite number.")
        lo, hi = bounds.get(col, (-1e9, 1e9))
        if val < lo or val > hi:
            raise ValueError(f"Feature '{col}' value {val} is outside physical range [{lo}, {hi}].")
        row[col] = val

        qstats = ranges.get(col)
        if qstats:
            p01, p99 = qstats.get("p01"), qstats.get("p99")
            if p01 is not None and val < p01:
                ood_warnings.append(
                    f"{col}={val:.2f} is below training 1st percentile ({p01:.2f}); extrapolation uncertainty elevated."
                )
            elif p99 is not None and val > p99:
                ood_warnings.append(
                    f"{col}={val:.2f} exceeds training 99th percentile ({p99:.2f}); extrapolation uncertainty elevated."
                )

    if len(missing_optional) >= 6:
        ood_warnings.append(
            f"{len(missing_optional)} optional soil texture/climate covariates were omitted; regression relies primarily on pH and Organic Matter."
        )

    return pd.DataFrame([row], columns=feature_columns), missing_optional, ood_warnings


def predict_npk_regression(
    features: dict[str, Any],
    artifacts_dir: Path = ARTIFACTS_DIR,
) -> dict[str, Any]:
    """Predict N, P, K concentrations independently (if validated models exist) and interpret thresholds."""
    reg_status = get_regression_status(artifacts_dir=artifacts_dir)
    if not reg_status["available"]:
        return {
            "available": False,
            "status": reg_status["status"],
            "diagnostic_method": "unavailable",
            "nutrients": None,
            "limitations": [
                "No validated NPK regression models have been trained and activated in this artifact directory."
            ],
        }

    schema = _load_json(artifacts_dir / FEATURE_SCHEMA_FILE)
    feature_columns = schema.get("feature_columns", REGRESSION_FEATURES)
    df_row, missing_optional, ood_warnings = _prepare_inference_row(
        features, feature_columns=feature_columns, feature_schema=schema
    )

    nutrients_out: dict[str, Any] = {}
    for nutrient, fname in MODEL_FILES.items():
        mpath = artifacts_dir / fname
        spec = NUTRIENT_SPECS[nutrient]
        if not mpath.is_file():
            nutrients_out[nutrient] = {
                "available": False,
                "status": "REJECTED_LOW_GENERALIZATION",
                "unit": spec["unit"],
                "lab_method": spec["lab_method"],
                "diagnostic_method": "unavailable_use_rule_based_or_lab_test",
                "reason": (
                    "Regression model for this nutrient was withheld because environmental predictors "
                    "alone did not pass spatial cross-validation generalization gates."
                ),
            }
            continue

        bundle = joblib.load(mpath)
        point_model = bundle["point_model"]
        q10_model = bundle.get("q10_model")
        q90_model = bundle.get("q90_model")
        used_cols = bundle.get("feature_columns", feature_columns)
        sub_row = df_row[used_cols]

        pred_val = float(max(0.0, point_model.predict(sub_row)[0]))
        low_val = float(max(0.0, q10_model.predict(sub_row)[0])) if q10_model is not None else None
        high_val = float(max(0.0, q90_model.predict(sub_row)[0])) if q90_model is not None else None
        if low_val is not None and low_val > pred_val:
            low_val = round(min(low_val, pred_val), 3)
        if high_val is not None and high_val < pred_val:
            high_val = round(max(high_val, pred_val), 3)

        interp = interpret_npk_concentration(nutrient, pred_val, low_val, high_val)
        cv_r2 = bundle.get("metrics", {}).get("test_r2")
        reliability = "moderate" if (cv_r2 or 0) >= 0.50 and not ood_warnings else "low"

        nutrients_out[nutrient] = {
            "available": True,
            "model_version": bundle.get("model_version", "1.0.0"),
            "algorithm": bundle.get("algorithm", "HistGradientBoostingRegressor"),
            "diagnostic_method": "ml_regression_plus_agronomic_threshold",
            "predicted_concentration": round(pred_val, 3),
            "unit": spec["unit"],
            "lab_method": spec["lab_method"],
            "prediction_interval_80pct": (
                {"lower": round(low_val, 3), "upper": round(high_val, 3)}
                if low_val is not None and high_val is not None
                else None
            ),
            "uncertainty_level": reliability,
            "threshold_interpretation": interp,
            "explanation": (
                f"Predicted {pred_val:.2f} {spec['unit']} from soil physicochemical covariates "
                f"(80% PI: {low_val:.2f}–{high_val:.2f} {spec['unit']}) -> {interp['status']} under {spec['lab_method']}."
                if low_val is not None and high_val is not None
                else f"Predicted {pred_val:.2f} {spec['unit']} -> {interp['status']}."
            ),
            "limitations": [
                spec["method_note"],
                "Trained on European LUCAS topsoil profiles; tropical/managed soils should confirm exact fertilizer rates with local lab testing.",
            ],
        }

    return {
        "available": True,
        "status": "TRAINED_REGRESSION",
        "model_version": reg_status.get("model_version", "1.0.0"),
        "diagnostic_method": "ml_regression_plus_agronomic_threshold",
        "dataset_source": reg_status.get("dataset_source"),
        "ood_detected": bool(ood_warnings),
        "ood_warnings": ood_warnings,
        "missing_optional_features": missing_optional,
        "nutrients": nutrients_out,
    }
