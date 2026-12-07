import argparse
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from backend.app.services.ml.npk_classifier import train_npk_models


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Train GradientBoostingClassifier NPK deficiency models on validated laboratory data."
    )
    parser.add_argument(
        "--dataset",
        type=str,
        default=None,
        help="Path to a validated laboratory CSV with N, P, K, pH, organic_matter, moisture, and verified NPK status columns.",
    )
    parser.add_argument(
        "--source",
        type=str,
        default="none",
        help="Dataset provenance/source URL or DOI.",
    )
    parser.add_argument(
        "--license",
        type=str,
        default="unspecified",
        help="Dataset license identifier.",
    )
    parser.add_argument(
        "--group-col",
        type=str,
        default=None,
        help="Optional sample/field ID column for leakage-resistant GroupShuffleSplit.",
    )
    parser.add_argument("--seed", type=int, default=42)
    args = parser.parse_args()

    result = train_npk_models(
        dataset_path=args.dataset,
        dataset_source=args.source,
        dataset_license=args.license,
        group_col=args.group_col,
        seed=args.seed,
    )
    print(json.dumps(result, indent=2))


if __name__ == "__main__":
    main()
