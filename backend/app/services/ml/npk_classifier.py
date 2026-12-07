"""Gradient-Boosted NPK Deficiency Classification Pipeline.

Trains and serves separate scikit-learn GradientBoostingClassifier pipelines for
Nitrogen, Phosphorus, and Potassium status (Deficient / Sufficient / Excessive).

Scientific integrity guarantees:
- Requires genuine, validated laboratory-labelled data with matching units.
- Never generates synthetic target labels from rule-based thresholds for production training.
- Reports `NOT_TRAINED: INSUFFICIENT_VALIDATED_LABELS` when verified labels are unavailable.
"""

from __future__ import annotations

import hashlib
import json
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import joblib
import numpy as np
import pandas as pd
from sklearn.dummy import DummyClassifier
from sklearn.ensemble import GradientBoostingClassifier
from sklearn.impute import SimpleImputer
from sklearn.metrics import (
    balanced_accuracy_score,
    classification_report,
    confusion_matrix,
    f1_score,
    precision_recall_fscore_support,
)
from sklearn.model_selection import GroupShuffleSplit, train_test_split
from sklearn.pipeline import Pipeline


PROJECT_ROOT = Path(__file__).resolve().parents[4]
ARTIFACTS_DIR = PROJECT_ROOT / "backend" / "app" / "ml_artifacts" / "npk_classifier"
MODEL_FILENAME = "npk_gb_models.joblib"
METADATA_FILENAME = "model_metadata.json"

FEATURE_COLUMNS = [
    "nitrogen",
    "phosphorus",
    "potassium",
    "ph",
    "organic_matter",
    "moisture",
]
TARGET_COLUMNS = [
    "nitrogen_status",
    "phosphorus_status",
    "potassium_status",
]
NPK_CLASSES = ["Deficient", "Sufficient", "Excessive"]
NOT_TRAINED_STATUS = "NOT_TRAINED: INSUFFICIENT_VALIDATED_LABELS"
MIN_VALIDATED_SAMPLES = 30
MODEL_VERSION = "1.0.0"


def _file_sha256(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as fh:
        for chunk in iter(lambda: fh.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def validate_feature_payload(features: dict[str, float]) -> pd.DataFrame:
    """Validate and order single-sample input features into a 1-row DataFrame."""
    cleaned: dict[str, float] = {}
    for col in FEATURE_COLUMNS:
        raw = features.get(col)
        if raw is None or (isinstance(raw, float) and np.isnan(raw)):
            cleaned[col] = np.nan
            continue
        val = float(raw)
        if not np.isfinite(val):
            raise ValueError(f"Feature '{col}' must be a finite number.")
        if col in {"nitrogen", "phosphorus", "potassium"} and (val < 0 or val > 2000):
            raise ValueError(f"Feature '{col}' must be between 0 and 2000 mg/kg.")
        if col == "ph" and (val < 0 or val > 14):
            raise ValueError("Feature 'ph' must be between 0 and 14.")
        if col in {"organic_matter", "moisture"} and (val < 0 or val > 100):
            raise ValueError(f"Feature '{col}' must be between 0 and 100%.")
        cleaned[col] = val

    return pd.DataFrame([cleaned], columns=FEATURE_COLUMNS)


def prepare_validated_dataset(
    df: pd.DataFrame,
    group_col: str | None = None,
) -> tuple[pd.DataFrame, pd.DataFrame, pd.Series | None]:
    """Validate feature columns, missing values, and verified NPK target labels."""
    missing_features = [col for col in FEATURE_COLUMNS if col not in df.columns]
    missing_targets = [col for col in TARGET_COLUMNS if col not in df.columns]
    if missing_features or missing_targets:
        raise ValueError(
            f"Dataset missing required columns: {missing_features + missing_targets}"
        )

    cleaned = df.copy()
    for col in FEATURE_COLUMNS:
        cleaned[col] = pd.to_numeric(cleaned[col], errors="coerce")

    # Drop rows with all features missing or missing target labels
    cleaned = cleaned.dropna(subset=TARGET_COLUMNS).copy()
    cleaned = cleaned.dropna(subset=FEATURE_COLUMNS, how="all").copy()

    for target in TARGET_COLUMNS:
        cleaned[target] = cleaned[target].astype(str).str.strip().str.title()
        invalid = set(cleaned[target].unique()) - set(NPK_CLASSES)
        if invalid:
            raise ValueError(
                f"Invalid label values in '{target}': {sorted(invalid)}. "
                f"Expected subset of {NPK_CLASSES}."
            )

    if len(cleaned) < MIN_VALIDATED_SAMPLES:
        raise ValueError(
            f"Only {len(cleaned)} validated labelled samples found; "
            f"at least {MIN_VALIDATED_SAMPLES} required."
        )

    groups = cleaned[group_col] if group_col and group_col in cleaned.columns else None
    return cleaned[FEATURE_COLUMNS], cleaned[TARGET_COLUMNS], groups


def _split_indices(
    X: pd.DataFrame,
    y_col: pd.Series,
    groups: pd.Series | None,
    test_size: float = 0.2,
    seed: int = 42,
) -> tuple[np.ndarray, np.ndarray]:
    """Leakage-resistant train/test split using GroupShuffleSplit when sample groups exist."""
    indices = np.arange(len(X))
    if groups is not None and groups.nunique() >= 5:
        splitter = GroupShuffleSplit(n_splits=1, test_size=test_size, random_state=seed)
        train_idx, test_idx = next(splitter.split(X, y_col, groups=groups))
        return train_idx, test_idx

    # Fall back to stratified split when sample-level groups are absent
    stratify = y_col if y_col.value_counts().min() >= 2 else None
    train_idx, test_idx = train_test_split(
        indices,
        test_size=test_size,
        random_state=seed,
        stratify=stratify,
    )
    return train_idx, test_idx


def _compute_class_imbalance(y: pd.Series) -> dict[str, Any]:
    counts = {cls: int((y == cls).sum()) for cls in NPK_CLASSES}
    total = max(1, len(y))
    ratios = {cls: round(count / total, 4) for cls, count in counts.items()}
    return {"counts": counts, "proportions": ratios, "total": int(len(y))}


def _write_metadata(artifacts_dir: Path, metadata: dict[str, Any]) -> None:
    artifacts_dir.mkdir(parents=True, exist_ok=True)
    (artifacts_dir / METADATA_FILENAME).write_text(
        json.dumps(metadata, indent=2), encoding="utf-8"
    )


def train_npk_models(
    dataset_path: str | Path | None,
    dataset_source: str = "unspecified",
    dataset_license: str = "unspecified",
    group_col: str | None = None,
    artifacts_dir: Path = ARTIFACTS_DIR,
    seed: int = 42,
    test_size: float = 0.2,
) -> dict[str, Any]:
    """Train separate GradientBoostingClassifier pipelines per nutrient target.

    If `dataset_path` is None, missing, or contains insufficient validated labels,
    writes `NOT_TRAINED: INSUFFICIENT_VALIDATED_LABELS` metadata and returns without
    fabricating any model artifact.
    """
    artifacts_dir.mkdir(parents=True, exist_ok=True)

    if dataset_path is None or not Path(dataset_path).is_file():
        meta = {
            "available": False,
            "status": NOT_TRAINED_STATUS,
            "model_version": None,
            "trained_at": None,
            "dataset_source": dataset_source,
            "dataset_license": dataset_license,
            "feature_columns": FEATURE_COLUMNS,
            "targets": TARGET_COLUMNS,
            "classes": NPK_CLASSES,
            "reason": (
                "No validated laboratory NPK-deficiency dataset file found with "
                "matching units and agronomist-reviewed target labels."
            ),
        }
        _write_metadata(artifacts_dir, meta)
        return meta

    path = Path(dataset_path)
    try:
        df = pd.read_csv(path)
        X, Y, groups = prepare_validated_dataset(df, group_col=group_col)
    except Exception as exc:
        meta = {
            "available": False,
            "status": NOT_TRAINED_STATUS,
            "model_version": None,
            "trained_at": None,
            "dataset_source": dataset_source,
            "dataset_license": dataset_license,
            "dataset_path": str(path),
            "feature_columns": FEATURE_COLUMNS,
            "targets": TARGET_COLUMNS,
            "classes": NPK_CLASSES,
            "reason": str(exc),
        }
        _write_metadata(artifacts_dir, meta)
        return meta

    # Verify each target has at least 2 distinct classes for classification
    for target in TARGET_COLUMNS:
        if Y[target].nunique() < 2:
            meta = {
                "available": False,
                "status": NOT_TRAINED_STATUS,
                "model_version": None,
                "trained_at": None,
                "dataset_source": dataset_source,
                "reason": f"Target '{target}' has fewer than 2 distinct classes.",
            }
            _write_metadata(artifacts_dir, meta)
            return meta

    models: dict[str, Pipeline] = {}
    metrics_by_target: dict[str, Any] = {}
    imbalance_by_target: dict[str, Any] = {}
    dummy_by_target: dict[str, Any] = {}

    # Leakage-resistant split shared across targets (grouped by sample/field if provided)
    train_idx, test_idx = _split_indices(
        X, Y[TARGET_COLUMNS[0]], groups=groups, test_size=test_size, seed=seed
    )
    X_train, X_test = X.iloc[train_idx], X.iloc[test_idx]

    for target in TARGET_COLUMNS:
        y_train = Y[target].iloc[train_idx]
        y_test = Y[target].iloc[test_idx]
        imbalance_by_target[target] = _compute_class_imbalance(Y[target])

        # Baseline DummyClassifier
        dummy = Pipeline(
            steps=[
                ("imputer", SimpleImputer(strategy="median")),
                ("clf", DummyClassifier(strategy="most_frequent", random_state=seed)),
            ]
        )
        dummy.fit(X_train, y_train)
        dummy_pred = dummy.predict(X_test)
        dummy_by_target[target] = {
            "strategy": "most_frequent",
            "macro_f1": round(
                float(f1_score(y_test, dummy_pred, average="macro", zero_division=0)), 4
            ),
            "balanced_accuracy": round(
                float(balanced_accuracy_score(y_test, dummy_pred)), 4
            ),
        }

        # GradientBoostingClassifier Pipeline with median missing-value imputation
        gb_pipeline = Pipeline(
            steps=[
                ("imputer", SimpleImputer(strategy="median")),
                (
                    "clf",
                    GradientBoostingClassifier(
                        n_estimators=100,
                        learning_rate=0.08,
                        max_depth=3,
                        subsample=0.85,
                        random_state=seed,
                    ),
                ),
            ]
        )
        gb_pipeline.fit(X_train, y_train)
        y_pred = gb_pipeline.predict(X_test)

        present_labels = [cls for cls in NPK_CLASSES if cls in set(y_test) | set(y_pred)]
        report = classification_report(
            y_test,
            y_pred,
            labels=present_labels,
            output_dict=True,
            zero_division=0,
        )
        prec, rec, _, _ = precision_recall_fscore_support(
            y_test, y_pred, labels=NPK_CLASSES, zero_division=0
        )
        cm = confusion_matrix(y_test, y_pred, labels=NPK_CLASSES)

        models[target] = gb_pipeline
        metrics_by_target[target] = {
            "macro_f1": round(
                float(f1_score(y_test, y_pred, average="macro", zero_division=0)), 4
            ),
            "balanced_accuracy": round(float(balanced_accuracy_score(y_test, y_pred)), 4),
            "per_class_precision": {
                cls: round(float(p), 4) for cls, p in zip(NPK_CLASSES, prec)
            },
            "per_class_recall": {
                cls: round(float(r), 4) for cls, r in zip(NPK_CLASSES, rec)
            },
            "classification_report": report,
            "confusion_matrix": {
                "labels": NPK_CLASSES,
                "matrix": cm.tolist(),
            },
        }

    bundle = {
        "model_version": MODEL_VERSION,
        "feature_columns": FEATURE_COLUMNS,
        "targets": TARGET_COLUMNS,
        "classes": NPK_CLASSES,
        "models": models,
    }
    joblib.dump(bundle, artifacts_dir / MODEL_FILENAME)

    meta = {
        "available": True,
        "status": "TRAINED",
        "model_version": MODEL_VERSION,
        "algorithm": "GradientBoostingClassifier",
        "trained_at": datetime.now(timezone.utc).isoformat(),
        "random_seed": seed,
        "dataset_source": dataset_source,
        "dataset_license": dataset_license,
        "dataset_sha256": _file_sha256(path),
        "sample_counts": {
            "total": int(len(X)),
            "train": int(len(X_train)),
            "test": int(len(X_test)),
            "grouped_split": bool(groups is not None and groups.nunique() >= 5),
        },
        "feature_columns": FEATURE_COLUMNS,
        "targets": TARGET_COLUMNS,
        "classes": NPK_CLASSES,
        "class_imbalance": imbalance_by_target,
        "dummy_baseline": dummy_by_target,
        "evaluation_metrics": metrics_by_target,
    }
    _write_metadata(artifacts_dir, meta)
    return meta


def get_ml_status(artifacts_dir: Path = ARTIFACTS_DIR) -> dict[str, Any]:
    """Return current availability, version, and training metadata of NPK ML models."""
    model_path = artifacts_dir / MODEL_FILENAME
    meta_path = artifacts_dir / METADATA_FILENAME

    if meta_path.is_file():
        try:
            meta = json.loads(meta_path.read_text(encoding="utf-8"))
        except Exception:
            meta = {}
    else:
        meta = {}

    if not model_path.is_file():
        return {
            "available": False,
            "status": meta.get("status", NOT_TRAINED_STATUS),
            "model_version": None,
            "algorithm": "GradientBoostingClassifier",
            "targets": TARGET_COLUMNS,
            "classes": NPK_CLASSES,
            "reason": meta.get(
                "reason",
                "No trained NPK model artifact is available. Validated laboratory NPK labels are required before training.",
            ),
            "trained_at": None,
        }

    return {
        "available": True,
        "status": meta.get("status", "TRAINED"),
        "model_version": meta.get("model_version", MODEL_VERSION),
        "algorithm": meta.get("algorithm", "GradientBoostingClassifier"),
        "targets": TARGET_COLUMNS,
        "classes": NPK_CLASSES,
        "trained_at": meta.get("trained_at"),
        "dataset_source": meta.get("dataset_source"),
        "evaluation_metrics": meta.get("evaluation_metrics"),
    }


def predict_npk_deficiency(
    features: dict[str, float],
    artifacts_dir: Path = ARTIFACTS_DIR,
) -> dict[str, Any]:
    """Predict N, P, and K deficiency status using saved GradientBoosting models.

    Gracefully returns `NOT_TRAINED: INSUFFICIENT_VALIDATED_LABELS` if no trained
    artifact exists instead of crashing or substituting rule-based heuristics.
    """
    df_row = validate_feature_payload(features)
    status_info = get_ml_status(artifacts_dir=artifacts_dir)
    model_path = artifacts_dir / MODEL_FILENAME

    if not status_info["available"] or not model_path.is_file():
        return {
            "available": False,
            "status": status_info["status"],
            "model_version": None,
            "predictions": None,
            "message": status_info.get(
                "reason",
                "Trained NPK classification model is not available.",
            ),
        }

    bundle = joblib.load(model_path)
    models: dict[str, Pipeline] = bundle["models"]
    predictions: dict[str, Any] = {}

    for target in TARGET_COLUMNS:
        pipeline = models[target]
        pred_label = str(pipeline.predict(df_row)[0])
        probs_map: dict[str, float] | None = None
        if hasattr(pipeline, "predict_proba"):
            raw_probs = pipeline.predict_proba(df_row)[0]
            clf_classes = list(pipeline.named_steps["clf"].classes_)
            probs_map = {
                str(cls): round(float(prob), 4)
                for cls, prob in zip(clf_classes, raw_probs)
            }
        predictions[target] = {
            "classification": pred_label,
            "probabilities": probs_map,
        }

    return {
        "available": True,
        "status": "TRAINED",
        "model_version": bundle.get("model_version", MODEL_VERSION),
        "predictions": predictions,
        "message": "Predicted using trained GradientBoostingClassifier models.",
    }
