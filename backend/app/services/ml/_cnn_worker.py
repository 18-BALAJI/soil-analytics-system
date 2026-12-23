"""Isolated one-shot subprocess worker for PyTorch CNN inference & Grad-CAM.

Allows memory-constrained containers (e.g. 512 MB cloud tiers) to execute
ResNet-18 inference and Grad-CAM without permanently pinning PyTorch RAM in
the long-lived FastAPI web process.
"""

from __future__ import annotations

import argparse
import base64
import json
import os
from pathlib import Path


def main() -> int:
    os.environ["SOILSENSE_CNN_SUBPROCESS"] = "0"

    parser = argparse.ArgumentParser(description="Run isolated CNN inference/Grad-CAM.")
    parser.add_argument(
        "--task",
        required=True,
        choices=[
            "soil_predict",
            "soil_gradcam",
            "soil_both",
            "foliar_predict",
            "foliar_gradcam",
            "foliar_both",
            "shap_fertility",
            "shap_npk",
        ],
    )
    parser.add_argument("--image", default="")
    parser.add_argument("--artifacts", required=True)
    parser.add_argument("--features", default="{}")
    parser.add_argument("--fertility-artifacts", default="")
    args = parser.parse_args()

    image_path = Path(args.image) if args.image else Path(".")
    artifacts_dir = Path(args.artifacts)

    if args.task == "soil_predict":
        from backend.app.services.ml.cnn_soil_classifier import predict_soil_cnn

        result = predict_soil_cnn(image_path, artifacts_dir=artifacts_dir)
    elif args.task == "soil_gradcam":
        from backend.app.services.ml.cnn_soil_classifier import generate_gradcam_overlay

        result = generate_gradcam_overlay(image_path, artifacts_dir=artifacts_dir)
    elif args.task == "soil_both":
        from backend.app.services.ml.cnn_soil_classifier import predict_and_gradcam_soil_cnn

        result = predict_and_gradcam_soil_cnn(image_path, artifacts_dir=artifacts_dir)
    elif args.task == "foliar_predict":
        from backend.app.services.ml.cnn_foliar_classifier import predict_foliar_cnn

        result = predict_foliar_cnn(image_path, artifacts_dir=artifacts_dir)
    elif args.task == "foliar_gradcam":
        from backend.app.services.ml.cnn_foliar_classifier import generate_foliar_gradcam_overlay

        result = generate_foliar_gradcam_overlay(image_path, artifacts_dir=artifacts_dir)
    elif args.task == "foliar_both":
        from backend.app.services.ml.cnn_foliar_classifier import predict_and_gradcam_foliar_cnn

        result = predict_and_gradcam_foliar_cnn(image_path, artifacts_dir=artifacts_dir)
    elif args.task == "shap_fertility":
        from backend.app.services.ml.explainability import explain_soil_fertility

        result = explain_soil_fertility(
            json.loads(args.features),
            artifacts_dir=artifacts_dir,
        )
    else:
        from backend.app.services.ml.explainability import explain_npk_prediction

        fert_dir = Path(args.fertility_artifacts) if args.fertility_artifacts else artifacts_dir
        kwargs = {"artifacts_dir": artifacts_dir}
        if args.fertility_artifacts:
            kwargs["fertility_artifacts_dir"] = fert_dir
        result = explain_npk_prediction(json.loads(args.features), **kwargs)

    if "png_bytes" in result:
        raw = result.pop("png_bytes")
        result["png_b64"] = base64.b64encode(raw).decode("ascii") if raw else None
    if isinstance(result.get("gradcam"), dict) and "png_bytes" in result["gradcam"]:
        raw = result["gradcam"].pop("png_bytes")
        result["gradcam"]["png_b64"] = base64.b64encode(raw).decode("ascii") if raw else None

    print(json.dumps(result))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
