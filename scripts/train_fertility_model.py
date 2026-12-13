import argparse
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from backend.app.services.ml.soil_fertility_classifier import (
    FERTILITY_CSV_PATH,
    train_soil_fertility_model,
)


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Train HistGradientBoostingClassifier on curated laboratory soil fertility data."
    )
    parser.add_argument("--dataset", type=Path, default=FERTILITY_CSV_PATH)
    parser.add_argument("--seed", type=int, default=42)
    args = parser.parse_args()

    result = train_soil_fertility_model(dataset_path=args.dataset, seed=args.seed)
    print(json.dumps(result, indent=2))


if __name__ == "__main__":
    main()
