"""Explainability utilities for structured ML and OpenCV visual soil analysis.

Provides:
1. Per-feature importance and local perturbation contributions for trained
   GradientBoostingClassifier NPK models (returns honest NOT_TRAINED status
   if no trained artifact is present).
2. Visual soil saliency/texture heatmap overlay via OpenCV (LAB darkness/humus
   contrast + Laplacian surface roughness energy) cleanly distinguished from
   neural Grad-CAM until a CNN model checkpoint is trained.
"""

from __future__ import annotations

import io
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


def explain_npk_prediction(
    features: dict[str, float],
    artifacts_dir: Path = ARTIFACTS_DIR,
) -> dict[str, Any]:
    """Compute global feature importances and local perturbation contributions per nutrient."""
    df_row = validate_feature_payload(features)
    status_info = get_ml_status(artifacts_dir=artifacts_dir)
    model_path = artifacts_dir / MODEL_FILENAME

    if not status_info["available"] or not model_path.is_file():
        return {
            "available": False,
            "status": status_info.get("status", NOT_TRAINED_STATUS),
            "model_version": None,
            "method": "gradient_boosting_feature_attribution",
            "explanations": None,
            "message": status_info.get(
                "reason",
                "No trained NPK model is available for feature attribution.",
            ),
        }

    bundle = joblib.load(model_path)
    models = bundle["models"]
    explanations: dict[str, Any] = {}

    # Neutral reference values for perturbation sensitivity when model is trained
    neutral_ref = {
        "nitrogen": 120.0,
        "phosphorus": 45.0,
        "potassium": 100.0,
        "ph": 6.5,
        "organic_matter": 2.5,
        "moisture": 25.0,
    }

    for target, pipeline in models.items():
        clf = pipeline.named_steps["clf"]
        pred_cls = str(pipeline.predict(df_row)[0])
        classes = list(clf.classes_)
        cls_idx = classes.index(pred_cls)
        base_prob = float(pipeline.predict_proba(df_row)[0][cls_idx])

        importances = getattr(clf, "feature_importances_", None)
        global_imp = {
            col: round(float(importances[i]), 4) if importances is not None else 0.0
            for i, col in enumerate(FEATURE_COLUMNS)
        }

        local_contributions: dict[str, float] = {}
        for col in FEATURE_COLUMNS:
            perturbed = df_row.copy()
            perturbed[col] = neutral_ref[col]
            pert_prob = float(pipeline.predict_proba(perturbed)[0][cls_idx])
            local_contributions[col] = round(base_prob - pert_prob, 4)

        sorted_drivers = sorted(
            local_contributions.items(), key=lambda kv: abs(kv[1]), reverse=True
        )
        explanations[target] = {
            "predicted_class": pred_cls,
            "predicted_probability": round(base_prob, 4),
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
        "method": "gradient_boosting_feature_attribution",
        "explanations": explanations,
        "message": "Computed global feature importances and local perturbation attributions.",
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

    # 1. Surface texture / granularity energy via smoothed absolute Laplacian
    lap = np.abs(cv2.Laplacian(gray, cv2.CV_32F, ksize=3))
    lap_blur = cv2.GaussianBlur(lap, (15, 15), 0)
    lap_norm = cv2.normalize(lap_blur, None, 0.0, 1.0, cv2.NORM_MINMAX)

    # 2. Local darkness / humus contrast on L channel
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
