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
from backend.app.services.ml.cnn_foliar_classifier import (
    FOLIAR_ARTIFACTS_DIR,
    predict_foliar_cnn,
)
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
    foliar_image_path: str | Path | None = None,
    foliar_artifacts_dir: Path = FOLIAR_ARTIFACTS_DIR,
) -> dict[str, Any]:
    """Run structured, visual, CNN, foliar screening, soil fertility, and multimodal synthesis."""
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

    foliar_result = None
    if foliar_image_path is not None and Path(foliar_image_path).is_file():
        foliar_result = predict_foliar_cnn(foliar_image_path, artifacts_dir=foliar_artifacts_dir)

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
            f"{cnn_result['prediction']} ({round(cnn_result['confidence'] * 100, 1)}% confidence; physical PSD only, not chemical NPK)."
        )

    if foliar_result and foliar_result.get("available"):
        foliar_pred = foliar_result["prediction"]
        cross_modal_notes.append(
            f"Foliar CNN ({foliar_result['backbone']} v{foliar_result['model_version']}) screened leaf appearance as "
            f"{foliar_pred} ({round(foliar_result['confidence'] * 100, 1)}% confidence; leaf screening, distinct from lab soil testing)."
        )
        fallback = ml_npk.get("rule_based_fallback", {}).get("assessments", {})
        if "Nitrogen" in foliar_pred and fallback.get("nitrogen_status", {}).get("classification") == "Sufficient":
            cross_modal_notes.append(
                "Cross-modal discrepancy: leaf image suggests Nitrogen chlorosis while soil N lab reading is Sufficient; check root/water uptake."
            )
        elif "Phosphorus" in foliar_pred and fallback.get("phosphorus_status", {}).get("classification") == "Sufficient":
            cross_modal_notes.append(
                "Cross-modal discrepancy: leaf purpling suggests Phosphorus stress while soil P is Sufficient; check cold soil/pH lockout."
            )
        elif "Potassium" in foliar_pred and fallback.get("potassium_status", {}).get("classification") == "Sufficient":
            cross_modal_notes.append(
                "Cross-modal discrepancy: leaf scorching suggests Potassium stress while soil K is Sufficient; check salinity/moisture."
            )

    has_imagery = visual_cv is not None or (foliar_result is not None and foliar_result.get("available"))
    return {
        "fusion_mode": "multimodal_with_imagery" if has_imagery else "structured_only",
        "fusion_method": "deterministic_multimodal_orchestration",
        "method_attribution": {
            "rule_based_advisory": "heuristic_agronomic_shi",
            "ml_npk_prediction": (
                "trained_gradient_boosting" if ml_npk.get("available") else "unavailable_with_rule_based_fallback"
            ),
            "npk_regression": (
                "ml_regression_plus_agronomic_threshold"
                if ml_npk.get("regression_available")
                else "unavailable"
            ),
            "ml_soil_fertility": (
                f"trained_{ml_fertility.get('algorithm', 'HistGradientBoostingClassifier')}"
                if ml_fertility.get("available")
                else "unavailable"
            ),
            "cnn_soil_classification": (
                f"trained_cnn_{cnn_result.get('backbone', 'resnet18')}_iso14688_psd"
                if cnn_result and cnn_result.get("available")
                else "not_run"
            ),
            "foliar_npk_classification": (
                f"trained_cnn_{foliar_result.get('backbone', 'resnet18')}_leaf_screening"
                if foliar_result and foliar_result.get("available")
                else "not_run"
            ),
        },
        "rule_based_advisory": {
            "advisory_type": "rule_based_heuristic",
            **rule_based,
        },
        "ml_npk_prediction": ml_npk,
        "npk_regression": ml_npk.get("npk_regression"),
        "ml_soil_fertility": ml_fertility,
        "visual_analysis": visual_cv,
        "cnn_soil_classification": cnn_result,
        "foliar_npk_classification": foliar_result,
        "cross_modal_notes": cross_modal_notes,
    }
