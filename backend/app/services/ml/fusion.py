"""Hybrid Multimodal Soil Diagnostic Fusion.

Combines:
1. Structured laboratory evaluation (rule-based SHI & gradient-boosted NPK status when trained).
2. Computer vision soil grading (PyTorch CNN PSD prediction + OpenCV color/texture analysis).

Strictly preserves transparency by separating model predictions from rule-based heuristics
and adjusting diagnostic confidence when visual texture/organic cues align or diverge.
"""

from __future__ import annotations

from pathlib import Path
from typing import Any

from backend.app.services.image_processing import analyze_soil_visuals
from backend.app.services.ml.cnn_soil_classifier import (
    CNN_ARTIFACTS_DIR,
    predict_soil_cnn,
)
from backend.app.services.ml.npk_classifier import (
    ARTIFACTS_DIR,
    predict_npk_deficiency,
)
from backend.app.services.ml.soil_fertility_classifier import (
    FERTILITY_ARTIFACTS_DIR,
    predict_soil_fertility,
)
from backend.app.services.soil_advisory import evaluate_soil_health


def run_multimodal_fusion(
    features: dict[str, float],
    image_path: str | Path | None = None,
    ml_artifacts_dir: Path = ARTIFACTS_DIR,
    cnn_artifacts_dir: Path = CNN_ARTIFACTS_DIR,
    fertility_artifacts_dir: Path = FERTILITY_ARTIFACTS_DIR,
) -> dict[str, Any]:
    """Run structured, visual, CNN, soil fertility, and multimodal consistency synthesis."""
    rule_based = evaluate_soil_health(
        nitrogen=features["nitrogen"],
        phosphorus=features["phosphorus"],
        potassium=features["potassium"],
        ph=features["ph"],
        organic_matter=features["organic_matter"],
        moisture=features["moisture"],
    )
    ml_npk = predict_npk_deficiency(features, artifacts_dir=ml_artifacts_dir)
    ml_fertility = predict_soil_fertility(features, artifacts_dir=fertility_artifacts_dir)

    visual_cv = None
    cnn_result = None
    if image_path is not None and Path(image_path).is_file():
        visual_cv = analyze_soil_visuals(image_path)
        cnn_result = predict_soil_cnn(image_path, artifacts_dir=cnn_artifacts_dir)

    # Cross-modal agronomic alignment signals (transparently documented)
    cross_modal_notes: list[str] = []
    if visual_cv is not None:
        darkness = visual_cv["soil_tone"]["darkness_index"]
        om = features["organic_matter"]
        if darkness > 60 and om < 1.5:
            cross_modal_notes.append(
                "Visual image shows dark soil tone while measured organic matter is low (<1.5%); verify moisture or mineral darkness."
            )
        elif darkness < 35 and om > 3.5:
            cross_modal_notes.append(
                "Visual image appears light/sandy while organic matter is high (>3.5%); double-check lighting or lab sample."
            )
        else:
            cross_modal_notes.append(
                "Visual color/humus profile is consistent with laboratory organic matter measurement."
            )

    if ml_fertility.get("available"):
        cross_modal_notes.append(
            f"Soil Fertility Classifier ({ml_fertility['algorithm']} v{ml_fertility['model_version']}) "
            f"predicted {ml_fertility['prediction']} ({round((ml_fertility['confidence'] or 0) * 100, 1)}% confidence)."
        )

    if cnn_result and cnn_result.get("available"):
        cross_modal_notes.append(
            f"CNN ({cnn_result['backbone']} v{cnn_result['model_version']}) classified soil physical grading as "
            f"{cnn_result['prediction']} ({round(cnn_result['confidence'] * 100, 1)}% confidence)."
        )

    return {
        "fusion_mode": "multimodal_with_imagery" if visual_cv else "structured_only",
        "rule_based_advisory": {
            "advisory_type": "rule_based_heuristic",
            **rule_based,
        },
        "ml_npk_prediction": ml_npk,
        "ml_soil_fertility": ml_fertility,
        "visual_analysis": visual_cv,
        "cnn_soil_classification": cnn_result,
        "cross_modal_notes": cross_modal_notes,
    }
