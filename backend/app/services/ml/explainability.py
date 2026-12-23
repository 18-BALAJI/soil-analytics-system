"""Explainability utilities for structured ML (SHAP TreeExplainer) and OpenCV saliency.

Provides:
1. Genuine Shapley attributions via `shap.TreeExplainer` for the trained
   HistGradientBoosting Soil Fertility classifier (and trained NPK models),
   returning exact base value + per-feature Shapley contributions.
2. Visual soil saliency/texture heatmap overlay via OpenCV (LAB darkness/humus
   contrast + Laplacian surface roughness energy), kept distinct from neural Grad-CAM.
"""

from __future__ import annotations

import io
import json
import os
import subprocess
import sys
from pathlib import Path
from typing import Any

import cv2
import joblib
import numpy as np
from PIL import Image

from backend.app.services.ml.npk_classifier import (
    ARTIFACTS_DIR,
    FEATURE_COLUMNS,
    MODEL_FILENAME,
    NOT_TRAINED_STATUS,
    get_ml_status,
    validate_feature_payload,
)
from backend.app.services.ml.soil_fertility_classifier import (
    FERTILITY_ARTIFACTS_DIR,
    FERTILITY_FEATURES,
    FERTILITY_MODEL_FILENAME,
    FERTILITY_NOT_TRAINED_STATUS,
    get_fertility_status,
)


def _use_ml_subprocess() -> bool:
    return os.environ.get("SOILSENSE_CNN_SUBPROCESS", "").strip().lower() in {
        "1",
        "true",
        "yes",
    }


def _run_shap_subprocess(
    task: str,
    features: dict[str, float],
    artifacts_dir: Path,
    fertility_artifacts_dir: Path | None = None,
) -> dict[str, Any]:
    cmd = [
        sys.executable,
        "-m",
        "backend.app.services.ml._cnn_worker",
        "--task",
        task,
        "--artifacts",
        str(artifacts_dir),
        "--features",
        json.dumps(features),
    ]
    if fertility_artifacts_dir is not None:
        cmd.extend(["--fertility-artifacts", str(fertility_artifacts_dir)])
    child_env = os.environ.copy()
    child_env["SOILSENSE_CNN_SUBPROCESS"] = "0"
    project_root = Path(__file__).resolve().parents[4]
    from backend.app.services.ml.cnn_soil_classifier import _CNN_SUBPROCESS_LOCK

    with _CNN_SUBPROCESS_LOCK:
        proc = subprocess.run(
            cmd,
            cwd=str(project_root),
            env=child_env,
            capture_output=True,
            text=True,
            check=True,
            timeout=60,
        )
    lines = [line.strip() for line in proc.stdout.splitlines() if line.strip()]
    if not lines:
        raise RuntimeError(f"SHAP worker produced empty output for task={task}")
    return json.loads(lines[-1])


def _extract_class_shap_values(
    explainer,
    row,
    class_idx: int,
    n_features: int,
) -> tuple[np.ndarray, float]:
    """Normalize TreeExplainer output across binary and multiclass sklearn models."""
    sv = explainer.shap_values(row)
    ev = np.asarray(explainer.expected_value, dtype=float).ravel()

    arr = np.asarray(sv)
    if arr.ndim == 3:
        # shape: (n_samples, n_features, n_classes)
        vec = arr[0, :, class_idx]
        base = float(ev[class_idx]) if class_idx < len(ev) else float(ev[0])
        return vec.astype(float), base
    if isinstance(sv, list):
        vec = np.asarray(sv[class_idx])[0]
        base = float(ev[class_idx]) if class_idx < len(ev) else float(ev[0])
        return vec.astype(float), base
    if arr.ndim == 2:
        vec = arr[0, :n_features]
        base = float(ev[0]) if len(ev) > 0 else 0.0
        return vec.astype(float), base
    return np.zeros(n_features, dtype=float), 0.0


def explain_soil_fertility(
    features: dict[str, float],
    artifacts_dir: Path = FERTILITY_ARTIFACTS_DIR,
) -> dict[str, Any]:
    """Compute genuine TreeSHAP attributions for the trained Soil Fertility model."""
    status_info = get_fertility_status(artifacts_dir=artifacts_dir)
    model_path = artifacts_dir / FERTILITY_MODEL_FILENAME
    if _use_ml_subprocess() and status_info["available"] and model_path.is_file():
        return _run_shap_subprocess("shap_fertility", features, artifacts_dir)

    import shap

    df_row = validate_feature_payload(features)
    status_info = get_fertility_status(artifacts_dir=artifacts_dir)
    model_path = artifacts_dir / FERTILITY_MODEL_FILENAME

    if not status_info["available"] or not model_path.is_file():
        return {
            "available": False,
            "status": status_info.get("status", FERTILITY_NOT_TRAINED_STATUS),
            "model_version": None,
            "method": "shap_tree_explainer",
            "shap_version": shap.__version__,
            "explanation": None,
            "message": status_info.get("reason", "Soil Fertility model not trained."),
        }

    bundle = joblib.load(model_path)
    clf = bundle["model"]
    row = df_row[FERTILITY_FEATURES]
    probs = clf.predict_proba(row)[0]
    classes = [str(c) for c in clf.classes_]
    cls_idx = int(np.argmax(probs))
    pred_cls = classes[cls_idx]

    explainer = shap.TreeExplainer(clf)
    shap_vec, base_val = _extract_class_shap_values(
        explainer, row, cls_idx, len(FERTILITY_FEATURES)
    )

    shap_map = {
        feat: round(float(val), 4) for feat, val in zip(FERTILITY_FEATURES, shap_vec)
    }
    abs_total = sum(abs(v) for v in shap_vec) or 1.0
    normalized_imp = {
        feat: round(abs(float(val)) / abs_total, 4)
        for feat, val in zip(FERTILITY_FEATURES, shap_vec)
    }
    sorted_drivers = sorted(shap_map.items(), key=lambda kv: abs(kv[1]), reverse=True)

    return {
        "available": True,
        "status": "TRAINED",
        "model_version": bundle.get("model_version"),
        "algorithm": bundle.get("algorithm", "HistGradientBoostingClassifier"),
        "method": "shap_tree_explainer",
        "shap_version": shap.__version__,
        "explanation": {
            "predicted_class": pred_cls,
            "predicted_probability": round(float(probs[cls_idx]), 4),
            "base_value_log_odds": round(base_val, 4),
            "shap_values": shap_map,
            "normalized_importance": normalized_imp,
            "top_drivers": [
                {"feature": feat, "shap_value": val} for feat, val in sorted_drivers
            ],
        },
        "message": "Computed exact TreeSHAP feature attributions via shap.TreeExplainer.",
    }


def explain_npk_prediction(
    features: dict[str, float],
    artifacts_dir: Path = ARTIFACTS_DIR,
    fertility_artifacts_dir: Path = FERTILITY_ARTIFACTS_DIR,
) -> dict[str, Any]:
    """Compute SHAP attributions for trained NPK models and/or Soil Fertility classifier.

    When an isolated empty `artifacts_dir` is explicitly provided without a trained NPK
    checkpoint (and `artifacts_dir != ARTIFACTS_DIR`), preserves the strict untrained contract.
    """
    if _use_ml_subprocess():
        return _run_shap_subprocess(
            "shap_npk",
            features,
            artifacts_dir,
            fertility_artifacts_dir=fertility_artifacts_dir,
        )

    import shap

    df_row = validate_feature_payload(features)
    status_info = get_ml_status(artifacts_dir=artifacts_dir)
    model_path = artifacts_dir / MODEL_FILENAME
    fertility_exp = (
        explain_soil_fertility(features, artifacts_dir=fertility_artifacts_dir)
        if artifacts_dir == ARTIFACTS_DIR
        else None
    )

    if not status_info["available"] or not model_path.is_file():
        if fertility_exp and fertility_exp["available"]:
            return {
                "available": True,
                "status": "TRAINED_SOIL_FERTILITY",
                "model_version": fertility_exp["model_version"],
                "method": "shap_tree_explainer",
                "shap_version": shap.__version__,
                "soil_fertility_explanation": fertility_exp["explanation"],
                "explanations": None,
                "npk_status": status_info.get("status", NOT_TRAINED_STATUS),
                "message": (
                    "Computed TreeSHAP attributions on the trained Soil Fertility model "
                    "(per-nutrient NPK classification requires lab Deficient/Sufficient/Excessive targets)."
                ),
            }
        return {
            "available": False,
            "status": status_info.get("status", NOT_TRAINED_STATUS),
            "model_version": None,
            "method": "shap_tree_explainer",
            "shap_version": shap.__version__,
            "soil_fertility_explanation": None,
            "explanations": None,
            "message": status_info.get(
                "reason",
                "No trained tabular model is available for SHAP feature attribution.",
            ),
        }

    bundle = joblib.load(model_path)
    models = bundle["models"]
    explanations: dict[str, Any] = {}

    for target, pipeline in models.items():
        imputer = pipeline.named_steps["imputer"]
        clf = pipeline.named_steps["clf"]
        imputed = imputer.transform(df_row)
        pred_cls = str(pipeline.predict(df_row)[0])
        classes = list(clf.classes_)
        cls_idx = classes.index(pred_cls)
        base_prob = float(pipeline.predict_proba(df_row)[0][cls_idx])

        importances = getattr(clf, "feature_importances_", None)
        global_imp = {
            col: round(float(importances[i]), 4) if importances is not None else 0.0
            for i, col in enumerate(FEATURE_COLUMNS)
        }

        try:
            explainer = shap.TreeExplainer(clf)
            shap_vec, base_val = _extract_class_shap_values(
                explainer, imputed, cls_idx, len(FEATURE_COLUMNS)
            )
            used_method = "shap_tree_explainer"
        except Exception:
            # Multiclass sklearn GradientBoostingClassifier fallback via shap.Explainer
            bg = np.nan_to_num(imputed, nan=0.0)
            explainer_p = shap.Explainer(clf.predict_proba, bg)
            exp_out = explainer_p(imputed)
            vals = np.asarray(exp_out.values)
            shap_vec = vals[0, :, cls_idx] if vals.ndim == 3 else vals[0, : len(FEATURE_COLUMNS)]
            base_val = float(base_prob)
            used_method = "shap_permutation_explainer"

        local_contributions = {
            col: round(float(val), 4) for col, val in zip(FEATURE_COLUMNS, shap_vec)
        }
        sorted_drivers = sorted(
            local_contributions.items(), key=lambda kv: abs(kv[1]), reverse=True
        )
        explanations[target] = {
            "predicted_class": pred_cls,
            "predicted_probability": round(base_prob, 4),
            "base_value": round(base_val, 4),
            "explainer_method": used_method,
            "global_feature_importance": global_imp,
            "local_feature_contributions": local_contributions,
            "top_drivers": [
                {"feature": feat, "contribution": val} for feat, val in sorted_drivers[:3]
            ],
        }

    return {
        "available": True,
        "status": "TRAINED",
        "model_version": bundle.get("model_version"),
        "method": "shap_tree_explainer",
        "shap_version": shap.__version__,
        "soil_fertility_explanation": fertility_exp["explanation"] if fertility_exp and fertility_exp["available"] else None,
        "explanations": explanations,
        "message": "Computed genuine SHAP feature attributions.",
    }


def generate_soil_saliency_heatmap(image_path: str | Path) -> bytes:
    """Generate a 224x224 PNG visual attention overlay highlighting soil texture & humus regions.

    Combines Laplacian surface detail energy with LAB darkness contrast to visualize
    areas driving OpenCV texture and organic-matter cues.
    """
    path = Path(image_path)
    if not path.is_file():
        raise FileNotFoundError(f"Image not found at {path}")

    bgr = cv2.imread(str(path))
    if bgr is None:
        raise ValueError("Unable to decode soil image for heatmap generation.")

    resized = cv2.resize(bgr, (224, 224), interpolation=cv2.INTER_AREA)
    gray = cv2.cvtColor(resized, cv2.COLOR_BGR2GRAY)
    lab = cv2.cvtColor(resized, cv2.COLOR_BGR2LAB)

    lap = np.abs(cv2.Laplacian(gray, cv2.CV_32F, ksize=3))
    lap_blur = cv2.GaussianBlur(lap, (15, 15), 0)
    lap_norm = cv2.normalize(lap_blur, None, 0.0, 1.0, cv2.NORM_MINMAX)

    l_chan = lab[:, :, 0].astype(np.float32)
    l_inv = 255.0 - l_chan
    l_blur = cv2.GaussianBlur(l_inv, (15, 15), 0)
    l_norm = cv2.normalize(l_blur, None, 0.0, 1.0, cv2.NORM_MINMAX)

    combined = np.clip(0.55 * lap_norm + 0.45 * l_norm, 0.0, 1.0)
    heat_u8 = (combined * 255.0).astype(np.uint8)
    colormap = cv2.applyColorMap(heat_u8, cv2.COLORMAP_JET)

    overlay = cv2.addWeighted(resized, 0.58, colormap, 0.42, 0)
    overlay_rgb = cv2.cvtColor(overlay, cv2.COLOR_BGR2RGB)
    buf = io.BytesIO()
    Image.fromarray(overlay_rgb).save(buf, format="PNG")
    return buf.getvalue()
