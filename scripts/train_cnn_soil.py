import argparse
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from backend.app.services.ml.cnn_soil_classifier import train_cnn_soil_classifier


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Train PyTorch ResNet/EfficientNet soil PSD classifier on curated Zenodo imagery."
    )
    parser.add_argument("--backbone", default="resnet18", choices=["resnet18", "efficientnet_b0"])
    parser.add_argument("--epochs", type=int, default=8)
    parser.add_argument("--batch-size", type=int, default=16)
    parser.add_argument("--lr", type=float, default=3e-4)
    parser.add_argument("--seed", type=int, default=42)
    parser.add_argument("--no-pretrained", action="store_true")
    args = parser.parse_args()

    result = train_cnn_soil_classifier(
        backbone=args.backbone,
        epochs=args.epochs,
        batch_size=args.batch_size,
        learning_rate=args.lr,
        seed=args.seed,
        pretrained=not args.no_pretrained,
    )
    print(json.dumps(result, indent=2))


if __name__ == "__main__":
    main()
