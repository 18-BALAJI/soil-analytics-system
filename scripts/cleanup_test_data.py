import argparse
import sys
from pathlib import Path

from sqlalchemy import func, or_

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from backend.app.core.database import SessionLocal
from backend.app.models import SoilImage, SoilRecord
from backend.app.services.storage import resolve_storage_path


TEST_SAMPLE_PREFIXES = ("TEST-", "VERIFY-", "SOIL-TEST-")
TEST_IMAGE_NAMES = {
    "api-test.jpg",
    "integration-test.jpg",
    "final-pipeline-test.jpg",
}


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Review or remove explicitly identified pipeline test records."
    )
    parser.add_argument(
        "--apply",
        action="store_true",
        help="Delete matching DB rows and their associated test files. Default is dry-run.",
    )
    args = parser.parse_args()
    db = SessionLocal()
    try:
        records = db.query(SoilRecord).filter(
            or_(
                *[
                    func.upper(SoilRecord.sample_code).like(f"{prefix}%")
                    for prefix in TEST_SAMPLE_PREFIXES
                ]
            )
        ).all()
        record_ids = {record.id for record in records}
        images = db.query(SoilImage).all()
        test_images = [
            image
            for image in images
            if (image.original_filename or "").lower() in TEST_IMAGE_NAMES
            or image.soil_id in record_ids
        ]

        print("Matching soil records:", [record.sample_code for record in records])
        print(
            "Matching image rows:",
            [f"{image.image_id}: {image.original_filename}" for image in test_images],
        )
        if not args.apply:
            print("Dry run only. Re-run with --apply to remove these matches.")
            return

        file_paths = {
            path
            for image in test_images
            for path in (
                resolve_storage_path(image.image_path),
                resolve_storage_path(image.processed_image_path),
            )
            if path is not None
        }
        for image in test_images:
            db.delete(image)
        for record in records:
            db.delete(record)
        db.commit()

        for path in file_paths:
            if path.is_file():
                path.unlink()
        print("Removed matching test rows and files.")
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()


if __name__ == "__main__":
    main()
