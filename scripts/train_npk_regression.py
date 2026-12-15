"""Train, benchmark, and validate independent NPK concentration regression models (Path B + Path C).

Reads the spatially split curated LUCAS dataset (`data/external/lucas_soil/lucas_npk_curated.csv`)
without using N, P, or K targets as input features (zero target leakage).

For each nutrient (nitrogen_g_kg, phosphorus_mg_kg, potassium_mg_kg):
1. Compares dummy median baseline, HistGradientBoostingRegressor (linear & log1p-target),
   RandomForestRegressor, and ExtraTreesRegressor using 5-fold spatial GroupKFold (point_id).
2. Selects the strongest generalizing architecture on spatial CV R2/MAE, refits on full train split,
   and fits HistGradientBoosting quantile estimators (q10 / q90) for prediction intervals.
3. Evaluates held-out test MAE, RMSE, R2, residuals, soil-texture subgroup metrics, and
   climatic-zone subgroup metrics.
4. Activates `*_model.joblib` ONLY if test_r2 >= MIN_TEST_R2 (0.25), preserving honest withholding
   when environmental covariates lack sufficient signal (e.g. heavily farmer-managed Olsen P).
"""

from __future__ import annotations

import argparse
import hashlib
import json
import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import joblib
import numpy as np
import pandas as pd
from sklearn.compose import TransformedTargetRegressor
from sklearn.dummy import DummyRegressor
from sklearn.ensemble import (
    ExtraTreesRegressor,
    HistGradientBoostingRegressor,
    RandomForestRegressor,
)
from sklearn.impute import SimpleImputer
from sklearn.metrics import mean_absolute_error, r2_score, root_mean_squared_error
from sklearn.model_selection import GroupKFold
from sklearn.pipeline import Pipeline

PROJECT_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(PROJECT_ROOT))

from backend.app.services.ml.npk_regressor import (
    ARTIFACTS_DIR,
    FEATURE_SCHEMA_FILE,
    METADATA_FILE,
    MODEL_FILES,
    NUTRIENT_SPECS,
    REGRESSION_FEATURES,
    THRESHOLD_REFERENCE_FILE,
    TRAINING_METRICS_FILE,
    get_threshold_reference,
)

DEFAULT_CURATED_CSV = PROJECT_ROOT / "data" / "external" / "lucas_soil" / "lucas_npk_curated.csv"
MIN_TEST_R2 = 0.25


def _sha256(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as fh:
        for chunk in iter(lambda: fh.read(1024 * 1024), b""):
            h.update(chunk)
    return h.hexdigest()


def _build_candidates(seed: int) -> dict[str, Any]:
    return {
        "HistGradientBoosting_raw": HistGradientBoostingRegressor(
            max_iter=200,
            learning_rate=0.06,
            max_depth=6,
            min_samples_leaf=25,
            l2_regularization=1.0,
            random_state=seed,
        ),
        "HistGradientBoosting_log1p": TransformedTargetRegressor(
            regressor=HistGradientBoostingRegressor(
                max_iter=200,
                learning_rate=0.06,
                max_depth=6,
                min_samples_leaf=25,
                l2_regularization=1.0,
                random_state=seed,
            ),
            func=np.log1p,
            inverse_func=np.expm1,
            check_inverse=False,
        ),
        "RandomForest_log1p": Pipeline(
            steps=[
                ("imputer", SimpleImputer(strategy="median")),
                (
                    "reg",
                    TransformedTargetRegressor(
                        regressor=RandomForestRegressor(
                            n_estimators=120,
                            max_depth=14,
                            min_samples_leaf=10,
                            n_jobs=-1,
                            random_state=seed,
                        ),
                        func=np.log1p,
                        inverse_func=np.expm1,
                        check_inverse=False,
                    ),
                ),
            ]
        ),
        "ExtraTrees_log1p": Pipeline(
            steps=[
                ("imputer", SimpleImputer(strategy="median")),
                (
                    "reg",
                    TransformedTargetRegressor(
                        regressor=ExtraTreesRegressor(
                            n_estimators=120,
                            max_depth=16,
                            min_samples_leaf=10,
                            n_jobs=-1,
                            random_state=seed,
                        ),
                        func=np.log1p,
                        inverse_func=np.expm1,
                        check_inverse=False,
                    ),
                ),
            ]
        ),
    }


def _subgroup_metrics(df_sub: pd.DataFrame, group_col: str, y_true: np.ndarray, y_pred: np.ndarray) -> dict[str, Any]:
    out: dict[str, Any] = {}
    for val, grp in df_sub.groupby(group_col, dropna=False):
        idx = grp.index.to_numpy()
        if len(idx) < 10:
            continue
        yt = y_true[idx]
        yp = y_pred[idx]
        out[str(val)] = {
            "count": int(len(idx)),
            "mae": round(float(mean_absolute_error(yt, yp)), 4),
            "rmse": round(float(root_mean_squared_error(yt, yp)), 4),
            "r2": round(float(r2_score(yt, yp)), 4),
        }
    return out


def _feature_importance_summary(model: Any, X: pd.DataFrame, y: np.ndarray, seed: int) -> dict[str, float]:
    # Extract tree importances or run fast permutation importance on held-out subset
    from sklearn.inspection import permutation_importance

    n_eval = min(1500, len(X))
    X_sub = X.iloc[:n_eval]
    y_sub = y[:n_eval]
    perm = permutation_importance(model, X_sub, y_sub, n_repeats=5, random_state=seed, scoring="r2")
    raw_imp = {col: max(0.0, float(val)) for col, val in zip(X.columns, perm.importances_mean)}
    total = sum(raw_imp.values()) or 1.0
    return {
        col: round(raw_imp[col] / total, 4)
        for col in sorted(raw_imp, key=lambda k: raw_imp[k], reverse=True)
    }


def train_regression_suite(
    curated_csv: Path = DEFAULT_CURATED_CSV,
    artifacts_dir: Path = ARTIFACTS_DIR,
    seed: int = 42,
    min_test_r2: float = MIN_TEST_R2,
) -> dict[str, Any]:
    """Run full Path B regression training, spatial CV, subgroup evaluation, and artifact export."""
    if not curated_csv.is_file():
        raise FileNotFoundError(f"Curated CSV not found: {curated_csv}")

    df = pd.read_csv(curated_csv, low_memory=False)
    artifacts_dir.mkdir(parents=True, exist_ok=True)

    # Leakage verification: ensure no NPK target ever appears inside input feature list
    for tcol in (spec["target_col"] for spec in NUTRIENT_SPECS.values()):
        assert tcol not in REGRESSION_FEATURES, f"Target leakage guard triggered for {tcol}"

    # Compute OOD schema statistics STRICTLY on training split to avoid test snooping
    train_all = df[df["split"] == "train"].reset_index(drop=True)
    test_all = df[df["split"] == "test"].reset_index(drop=True)

    feature_quantiles: dict[str, dict[str, float]] = {}
    for col in REGRESSION_FEATURES:
        s = pd.to_numeric(train_all[col], errors="coerce").dropna()
        feature_quantiles[col] = {
            "p01": round(float(s.quantile(0.01)), 4),
            "p05": round(float(s.quantile(0.05)), 4),
            "median": round(float(s.median()), 4),
            "p95": round(float(s.quantile(0.95)), 4),
            "p99": round(float(s.quantile(0.99)), 4),
            "non_null_pct": round(float(len(s) / max(1, len(train_all)) * 100.0), 2),
        }

    schema_payload = {
        "schema_version": "1.0.0",
        "dataset_source": "Processed LUCAS Topsoil Survey (Zenodo 22845926)",
        "feature_columns": REGRESSION_FEATURES,
        "feature_units": {
            "ph": "0-14 (pH_H2O)",
            "organic_matter": "% (Van Bemmelen OC/10 * 1.724)",
            "awc": "fraction 0-1 (Available Water Capacity)",
            "clay": "%",
            "silt": "%",
            "sand": "%",
            "coarse": "%",
            "bulk_density": "g/cm3",
            "caco3": "g/kg",
            "elevation": "m",
            "tmean_y": "deg C",
            "ptot_y": "mm/year",
        },
        "feature_quantiles": feature_quantiles,
    }
    (artifacts_dir / FEATURE_SCHEMA_FILE).write_text(json.dumps(schema_payload, indent=2), encoding="utf-8")
    (artifacts_dir / THRESHOLD_REFERENCE_FILE).write_text(
        json.dumps(get_threshold_reference(), indent=2), encoding="utf-8"
    )

    targets_report: dict[str, Any] = {}
    rejected_targets: dict[str, Any] = {}
    active_models: dict[str, str] = {}

    for nutrient, spec in NUTRIENT_SPECS.items():
        tcol = spec["target_col"]
        tr = train_all.dropna(subset=[tcol]).reset_index(drop=True)
        te = test_all.dropna(subset=[tcol]).reset_index(drop=True)

        X_tr = tr[REGRESSION_FEATURES]
        y_tr = tr[tcol].to_numpy(dtype=np.float64)
        g_tr = tr["point_id"].to_numpy()

        X_te = te[REGRESSION_FEATURES]
        y_te = te[tcol].to_numpy(dtype=np.float64)

        # Dummy median baseline on test set
        dummy = DummyRegressor(strategy="median").fit(X_tr, y_tr)
        dummy_pred = np.clip(dummy.predict(X_te), 0.0, None)
        dummy_metrics = {
            "mae": round(float(mean_absolute_error(y_te, dummy_pred)), 4),
            "rmse": round(float(root_mean_squared_error(y_te, dummy_pred)), 4),
            "r2": round(float(r2_score(y_te, dummy_pred)), 4),
        }

        # 5-fold GroupKFold comparison on train split
        gkf = GroupKFold(n_splits=5)
        candidates = _build_candidates(seed=seed)
        cv_comparison: dict[str, dict[str, float]] = {}

        best_name = None
        best_cv_r2 = -999.0

        for cname, proto in candidates.items():
            fold_r2, fold_mae, fold_rmse = [], [], []
            for f_tr_idx, f_val_idx in gkf.split(X_tr, y_tr, groups=g_tr):
                from sklearn.base import clone

                est = clone(proto)
                est.fit(X_tr.iloc[f_tr_idx], y_tr[f_tr_idx])
                f_pred = np.clip(est.predict(X_tr.iloc[f_val_idx]), 0.0, None)
                fold_r2.append(float(r2_score(y_tr[f_val_idx], f_pred)))
                fold_mae.append(float(mean_absolute_error(y_tr[f_val_idx], f_pred)))
                fold_rmse.append(float(root_mean_squared_error(y_tr[f_val_idx], f_pred)))

            mean_r2 = float(np.mean(fold_r2))
            cv_comparison[cname] = {
                "cv_r2_mean": round(mean_r2, 4),
                "cv_r2_std": round(float(np.std(fold_r2)), 4),
                "cv_mae_mean": round(float(np.mean(fold_mae)), 4),
                "cv_rmse_mean": round(float(np.mean(fold_rmse)), 4),
            }
            if mean_r2 > best_cv_r2:
                best_cv_r2 = mean_r2
                best_name = cname

        # Refit best candidate on full training split
        from sklearn.base import clone

        best_model = clone(candidates[best_name])
        best_model.fit(X_tr, y_tr)
        y_pred_te = np.clip(best_model.predict(X_te), 0.0, None)

        test_r2 = float(r2_score(y_te, y_pred_te))
        test_mae = float(mean_absolute_error(y_te, y_pred_te))
        test_rmse = float(root_mean_squared_error(y_te, y_pred_te))
        residuals = y_te - y_pred_te

        summary_metrics = {
            "unit": spec["unit"],
            "lab_method": spec["lab_method"],
            "sample_counts": {"train": int(len(tr)), "test": int(len(te))},
            "selected_algorithm": best_name,
            "dummy_median_baseline": dummy_metrics,
            "cv_5fold_spatial_comparison": cv_comparison,
            "test_mae": round(test_mae, 4),
            "test_rmse": round(test_rmse, 4),
            "test_r2": round(test_r2, 4),
            "residual_summary": {
                "mean_bias": round(float(np.mean(residuals)), 4),
                "abs_p50": round(float(np.percentile(np.abs(residuals), 50)), 4),
                "abs_p90": round(float(np.percentile(np.abs(residuals), 90)), 4),
            },
            "subgroup_texture": _subgroup_metrics(te.reset_index(drop=True), "texture_group", y_te, y_pred_te),
            "subgroup_climate": _subgroup_metrics(te.reset_index(drop=True), "climate_zone", y_te, y_pred_te),
            "feature_importance": _feature_importance_summary(best_model, X_te, y_te, seed=seed),
            "activated": bool(test_r2 >= min_test_r2),
        }

        artifact_path = artifacts_dir / MODEL_FILES[nutrient]
        if test_r2 >= min_test_r2:
            # Train quantile models (q10, q90) for prediction uncertainty intervals
            q10 = HistGradientBoostingRegressor(
                loss="quantile", quantile=0.10, max_iter=150, learning_rate=0.06,
                max_depth=5, min_samples_leaf=30, random_state=seed,
            ).fit(X_tr, y_tr)
            q90 = HistGradientBoostingRegressor(
                loss="quantile", quantile=0.90, max_iter=150, learning_rate=0.06,
                max_depth=5, min_samples_leaf=30, random_state=seed,
            ).fit(X_tr, y_tr)

            q10_pred = np.clip(q10.predict(X_te), 0.0, None)
            q90_pred = np.clip(q90.predict(X_te), 0.0, None)
            coverage = float(np.mean((y_te >= q10_pred) & (y_te <= q90_pred)))
            summary_metrics["interval_80pct_empirical_coverage"] = round(coverage, 4)

            joblib.dump(
                {
                    "model_version": "1.0.0",
                    "nutrient": nutrient,
                    "unit": spec["unit"],
                    "algorithm": best_name,
                    "feature_columns": REGRESSION_FEATURES,
                    "point_model": best_model,
                    "q10_model": q10,
                    "q90_model": q90,
                    "metrics": summary_metrics,
                },
                artifact_path,
            )
            targets_report[nutrient] = summary_metrics
            active_models[nutrient] = MODEL_FILES[nutrient]
        else:
            if artifact_path.is_file():
                artifact_path.unlink()
            summary_metrics["withheld_reason"] = (
                f"Held-out spatial test R2 ({test_r2:.4f}) is below activation threshold ({min_test_r2:.2f}); "
                "management-driven variability cannot be reliably predicted without lab test measurements."
            )
            rejected_targets[nutrient] = summary_metrics

    training_metrics = {
        "evaluated_at": datetime.now(timezone.utc).isoformat(),
        "random_seed": seed,
        "min_test_r2_gate": min_test_r2,
        "dataset_csv": (
            str(curated_csv.resolve().relative_to(PROJECT_ROOT)).replace("\\", "/")
            if curated_csv.resolve().is_relative_to(PROJECT_ROOT)
            else str(curated_csv)
        ),
        "dataset_sha256": _sha256(curated_csv),
        "targets": targets_report,
        "rejected_targets": rejected_targets,
    }
    (artifacts_dir / TRAINING_METRICS_FILE).write_text(
        json.dumps(training_metrics, indent=2), encoding="utf-8"
    )

    metadata = {
        "available": bool(active_models),
        "status": "TRAINED_REGRESSION" if active_models else "NOT_TRAINED: NO_VALIDATED_REGRESSION_ARTIFACTS",
        "model_version": "1.0.0",
        "method": "ml_regression_plus_agronomic_threshold",
        "primary_algorithm": "GroupKFold-selected Tree Ensemble + Quantile Intervals",
        "dataset_source": "Processed LUCAS Topsoil Survey (Zenodo 22845926; European Commission JRC)",
        "dataset_license": "CC-BY-4.0",
        "trained_at": datetime.now(timezone.utc).isoformat(),
        "feature_columns": REGRESSION_FEATURES,
        "active_models": active_models,
        "withheld_targets": list(rejected_targets.keys()),
    }
    (artifacts_dir / METADATA_FILE).write_text(json.dumps(metadata, indent=2), encoding="utf-8")
    return {"metadata": metadata, "training_metrics": training_metrics}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Train Path B LUCAS soil NPK regression models.")
    parser.add_argument("--csv", type=str, default=str(DEFAULT_CURATED_CSV))
    parser.add_argument("--seed", type=int, default=42)
    parser.add_argument("--min-r2", type=float, default=MIN_TEST_R2)
    args = parser.parse_args()
    res = train_regression_suite(curated_csv=Path(args.csv), seed=args.seed, min_test_r2=args.min_r2)
    print(json.dumps(res["metadata"], indent=2))
    for t, m in res["training_metrics"]["targets"].items():
        print(f"ACTIVATED {t}: algo={m['selected_algorithm']} R2={m['test_r2']} MAE={m['test_mae']} RMSE={m['test_rmse']}")
    for t, m in res["training_metrics"]["rejected_targets"].items():
        print(f"WITHHELD  {t}: algo={m['selected_algorithm']} R2={m['test_r2']} MAE={m['test_mae']} RMSE={m['test_rmse']}")
