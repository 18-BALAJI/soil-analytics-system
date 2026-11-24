import argparse
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from backend.app.services.storage.reconcile import reconcile_images


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Find missing image files, storage keys, and unreferenced files."
    )
    parser.add_argument(
        "--fix",
        action="store_true",
        help="Update DB paths when matching files are found; never deletes files.",
    )
    args = parser.parse_args()
    print(json.dumps(reconcile_images(apply_fixes=args.fix), indent=2))


if __name__ == "__main__":
    main()
