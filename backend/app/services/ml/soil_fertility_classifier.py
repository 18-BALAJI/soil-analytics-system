"""Laboratory Soil Fertility Gradient-Boosting Classifier.

Trains a scikit-learn HistGradientBoostingClassifier on the deduplicated
880-sample Indian Laboratory Soil Fertility dataset
(`data/external/soil_fertility/soil_fertility_curated.csv`) to classify soils
into authentic agronomist/lab-assigned fertility grades:
- Low Fertility
- Medium Fertility
- High Fertility

Compatible with `shap.TreeExplainer` for exact TreeSHAP feature attributions
and gracefully handles optional/missing `moisture` values via validated chemistry inputs.
"""

from __future__ import annotations

import hashlib
import json
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import joblib
import numpy as np

from backend.app.services.ml.npk_classifier import validate_feature_payload

PROJECT_ROOT = Path(__file__).resolve().parents[4]
FERTILITY_CSV_PATH = (
    PROJECT_ROOT / "data" / "external" / "soil_fertility" / "soil_fertility_curated.csv"
)
FERTILITY_ARTIFACTS_DIR = PROJECT_ROOT / "backend" / "app" / "ml_artifacts" / "soil_fertility"
FERTILITY_MODEL_FILENAME = "fertility_hgb_v1.joblib"
FERTILITY_METADATA_FILENAME = "fertility_metadata.json"

FERTILITY_FEATURES = [
    "nitrogen",
    "phosphorus",
    "potassium",
    "ph",
    "organic_matter",
]
FERTILITY_CLASSES = ["Low Fertility", "Medium Fertility", "High Fertility"]
FERTILITY_NOT_TRAINED_STATUS = "NOT_TRAINED: NO_FERTILITY_MODEL"
FERTILITY_MODEL_VERSION = "1.0.0"


def _file_sha256(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as fh:
        for chunk in iter(lambda: fh.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def train_soil_fertility_model(
    dataset_path: Path = FERTILITY_CSV_PATH,
    artifacts_dir: Path = FERTILITY_ARTIFACTS_DIR,
    seed: int = 42,
) -> dict[str, Any]:
    """Train and evaluate HistGradientBoostingClassifier on verified lab soil fertility data."""
    import pandas as pd
    from sklearn.dummy import DummyClassifier
    from sklearn.ensemble import HistGradientBoostingClassifier
    from sklearn.metrics import (
        accuracy_score,
        balanced_accuracy_score,
        classification_report,
        confusion_matrix,
        f1_score,
    )
    from sklearn.model_selection import StratifiedKFold, cross_val_score

    artifacts_dir.mkdir(parents=True, exist_ok=True)
    if not Path(dataset_path).is_file():
        meta = {
            "available": False,
            "status": FERTILITY_NOT_TRAINED_STATUS,
            "model_version": None,
            "reason": f"Curated soil fertility dataset not found at {dataset_path}.",
        }
        (artifacts_dir / FERTILITY_METADATA_FILENAME).write_text(
            json.dumps(meta, indent=2), encoding="utf-8"
        )
        return meta

    df = pd.read_csv(dataset_path)
    missing = [c for c in [*FERTILITY_FEATURES, "fertility_grade", "split"] if c not in df.columns]
    if missing:
        raise ValueError(f"Curated soil fertility CSV missing columns: {missing}")

    train_df = df[df["split"] == "train"].reset_index(drop=True)
    test_df = df[df["split"] == "test"].reset_index(drop=True)

    X_train = train_df[FERTILITY_FEATURES]
    y_train = train_df["fertility_grade"]
    X_test = test_df[FERTILITY_FEATURES]
    y_test = test_df["fertility_grade"]

    dummy = DummyClassifier(strategy="most_frequent", random_state=seed)
    dummy.fit(X_train, y_train)
    dummy_preds = dummy.predict(X_test)

    clf = HistGradientBoostingClassifier(
        max_iter=150,
        learning_rate=0.05,
        max_depth=4,
        min_samples_leaf=10,
        l2_regularization=0.5,
        class_weight="balanced",
        random_state=seed,
    )

    cv = StratifiedKFold(n_splits=5, shuffle=True, random_state=seed)
    cv_acc = float(cross_val_score(clf, X_train, y_train, cv=cv, scoring="accuracy").mean())
    cv_f1 = float(cross_val_score(clf, X_train, y_train, cv=cv, scoring="f1_macro").mean())

    clf.fit(X_train, y_train)
    y_pred = clf.predict(X_test)

    report = classification_report(
        y_test,
        y_pred,
        labels=FERTILITY_CLASSES,
        output_dict=True,
        zero_division=0,
    )
    cm = confusion_matrix(y_test, y_pred, labels=FERTILITY_CLASSES)

    bundle = {
        "model_version": FERTILITY_MODEL_VERSION,
        "algorithm": "HistGradientBoostingClassifier",
        "feature_columns": FERTILITY_FEATURES,
        "classes": list(clf.classes_),
        "model": clf,
        "background_sample": X_train.sample(min(100, len(X_train)), random_state=seed),
    }
    joblib.dump(bundle, artifacts_dir / FERTILITY_MODEL_FILENAME)

    meta = {
        "available": True,
        "status": "TRAINED",
        "model_version": FERTILITY_MODEL_VERSION,
        "algorithm": "HistGradientBoostingClassifier",
        "trained_at": datetime.now(timezone.utc).isoformat(),
        "random_seed": seed,
        "dataset_source": "Indian Laboratory Soil Fertility Dataset (880 deduplicated Mendeley / SHC lab samples)",
        "dataset_sha256": _file_sha256(Path(dataset_path)),
        "feature_columns": FERTILITY_FEATURES,
        "classes": FERTILITY_CLASSES,
        "split_counts": {"train": int(len(train_df)), "test": int(len(test_df))},
        "class_distribution": df["fertility_grade"].value_counts().to_dict(),
        "cv_metrics_train": {
            "accuracy": round(cv_acc, 4),
            "macro_f1": round(cv_f1, 4),
        },
        "dummy_baseline": {
            "accuracy": round(float(accuracy_score(y_test, dummy_preds)), 4),
            "macro_f1": round(float(f1_score(y_test, dummy_preds, average="macro", zero_division=0)), 4),
            "balanced_accuracy": round(float(balanced_accuracy_score(y_test, dummy_preds)), 4),
        },
        "test_metrics": {
            "accuracy": round(float(accuracy_score(y_test, y_pred)), 4),
            "macro_f1": round(float(f1_score(y_test, y_pred, average="macro", zero_division=0)), 4),
            "balanced_accuracy": round(float(balanced_accuracy_score(y_test, y_pred)), 4),
            "classification_report": report,
            "confusion_matrix": {"labels": FERTILITY_CLASSES, "matrix": cm.tolist()},
        },
    }
    (artifacts_dir / FERTILITY_METADATA_FILENAME).write_text(
        json.dumps(meta, indent=2), encoding="utf-8"
    )
    return meta


def get_fertility_status(artifacts_dir: Path = FERTILITY_ARTIFACTS_DIR) -> dict[str, Any]:
    """Return status, metadata, and held-out test metrics of the Soil Fertility classifier."""
    model_path = artifacts_dir / FERTILITY_MODEL_FILENAME
    meta_path = artifacts_dir / FERTILITY_METADATA_FILENAME
    meta = json.loads(meta_path.read_text(encoding="utf-8")) if meta_path.is_file() else {}
    if not model_path.is_file():
        return {
            "available": False,
            "status": meta.get("status", FERTILITY_NOT_TRAINED_STATUS),
            "model_version": None,
            "algorithm": "HistGradientBoostingClassifier",
            "features": FERTILITY_FEATURES,
            "classes": FERTILITY_CLASSES,
            "reason": meta.get("reason", "Soil Fertility classifier has not been trained yet."),
        }
    return {
        "available": True,
        "status": meta.get("status", "TRAINED"),
        "model_version": meta.get("model_version", FERTILITY_MODEL_VERSION),
        "algorithm": meta.get("algorithm", "HistGradientBoostingClassifier"),
        "trained_at": meta.get("trained_at"),
        "dataset_source": meta.get("dataset_source"),
        "features": meta.get("feature_columns", FERTILITY_FEATURES),
        "classes": meta.get("classes", FERTILITY_CLASSES),
        "split_counts": meta.get("split_counts"),
        "cv_metrics_train": meta.get("cv_metrics_train"),
        "dummy_baseline": meta.get("dummy_baseline"),
        "test_metrics": meta.get("test_metrics"),
    }


def predict_soil_fertility(
    features: dict[str, float],
    artifacts_dir: Path = FERTILITY_ARTIFACTS_DIR,
) -> dict[str, Any]:
    """Predict laboratory soil fertility grade (`Low / Medium / High Fertility`)."""
    validated = validate_feature_payload(features)
    status = get_fertility_status(artifacts_dir=artifacts_dir)
    model_path = artifacts_dir / FERTILITY_MODEL_FILENAME

    if not status["available"] or not model_path.is_file():
        return {
            "available": False,
            "status": status["status"],
            "model_version": None,
            "prediction": None,
            "confidence": None,
            "probabilities": None,
        }

    bundle = joblib.load(model_path)
    clf = bundle["model"]
    row = validated[FERTILITY_FEATURES]
    probs = clf.predict_proba(row)[0]
    classes = [str(c) for c in clf.classes_]
    best_idx = int(np.argmax(probs))

    ordered_probs = {cls: round(float(probs[classes.index(cls)]), 4) for cls in FERTILITY_CLASSES if cls in classes}
    return {
        "available": True,
        "status": "TRAINED",
        "model_version": bundle.get("model_version", FERTILITY_MODEL_VERSION),
        "algorithm": bundle.get("algorithm", "HistGradientBoostingClassifier"),
        "prediction": classes[best_idx],
        "confidence": round(float(probs[best_idx]), 4),
        "probabilities": ordered_probs,
    }
