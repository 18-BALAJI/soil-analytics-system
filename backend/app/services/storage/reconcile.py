from pathlib import Path

from sqlalchemy.orm import Session

from backend.app.core.database import SessionLocal
from backend.app.models import SoilImage
from backend.app.services.storage import data_root, path_to_storage_key, resolve_storage_path


def _find_existing_file(stored_path: str | None) -> Path | None:
    if not stored_path:
        return None
    expected = resolve_storage_path(stored_path)
    if expected and expected.is_file():
        return expected

    filename = Path(stored_path).name
    if not filename:
        return None
    root = data_root()
    for folder in (root / "uploads", root / "processed"):
        if folder.is_dir():
            match = next((path for path in folder.rglob(filename) if path.is_file()), None)
            if match:
                return match
    return None


def reconcile_images(apply_fixes: bool = False) -> dict[str, list[str]]:
    db: Session = SessionLocal()
    report: dict[str, list[str]] = {
        "missing_originals": [],
        "missing_processed": [],
        "repaired": [],
        "orphan_files": [],
    }
    try:
        images = db.query(SoilImage).all()
        referenced: set[Path] = set()
        for image in images:
            for column, label in (
                ("image_path", "original"),
                ("processed_image_path", "processed"),
            ):
                stored_path = getattr(image, column)
                if not stored_path:
                    if label == "processed":
                        report["missing_processed"].append(str(image.image_id))
                    continue
                resolved = _find_existing_file(stored_path)
                if resolved is None:
                    report[
                        "missing_originals" if label == "original" else "missing_processed"
                    ].append(
                        f"{image.image_id}: {stored_path}"
                    )
                    continue
                referenced.add(resolved.resolve())
                canonical_key = path_to_storage_key(resolved)
                if canonical_key != stored_path:
                    report["repaired"].append(
                        f"{image.image_id}: {stored_path} -> {canonical_key}"
                    )
                    if apply_fixes:
                        setattr(image, column, canonical_key)

        if apply_fixes:
            db.commit()
        for folder in (data_root() / "uploads", data_root() / "processed"):
            if folder.is_dir():
                for path in folder.rglob("*"):
                    if (
                        path.is_file()
                        and path.name != ".gitkeep"
                        and path.resolve() not in referenced
                    ):
                        report["orphan_files"].append(str(path))
        return report
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()
