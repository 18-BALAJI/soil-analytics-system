"""PostgreSQL binary persistence fallback for soil image artifacts.

Ensures uploaded original and processed soil imagery survives ephemeral
container restarts/sleeps when cloud object storage is not configured.
"""

from __future__ import annotations

from pathlib import Path

from sqlalchemy.orm import Session

from backend.app.models.soil_image import SoilImageBlob


def _guess_content_type(path: Path) -> str:
    ext = path.suffix.lower()
    if ext in {".jpg", ".jpeg"}:
        return "image/jpeg"
    return "image/png"


def persist_soil_image_blobs(
    db: Session,
    image_id: int,
    variants: dict[str, Path | None],
) -> None:
    """Stage binary payloads for available variants on the current SQLAlchemy session."""
    for variant, path in variants.items():
        if path is None or not path.is_file():
            continue
        raw = path.read_bytes()
        if not raw:
            continue
        existing = (
            db.query(SoilImageBlob)
            .filter(SoilImageBlob.image_id == image_id, SoilImageBlob.variant == variant)
            .first()
        )
        ctype = _guess_content_type(path)
        if existing is not None:
            existing.data = raw
            existing.content_type = ctype
        else:
            db.add(
                SoilImageBlob(
                    image_id=image_id,
                    variant=variant,
                    content_type=ctype,
                    data=raw,
                )
            )


def restore_soil_image_blob(
    db: Session,
    image_id: int,
    variant: str,
    target_path: Path | None,
) -> Path | None:
    """Restore an image variant from PostgreSQL onto local disk if missing."""
    if target_path is not None and target_path.is_file():
        return target_path
    if db is None or target_path is None:
        return None
    blob = (
        db.query(SoilImageBlob)
        .filter(SoilImageBlob.image_id == image_id, SoilImageBlob.variant == variant)
        .first()
    )
    if blob is None or not blob.data:
        return None
    target_path.parent.mkdir(parents=True, exist_ok=True)
    target_path.write_bytes(blob.data)
    return target_path
