from pathlib import Path
from uuid import uuid4

from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile, status
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from backend.app.core.config import settings
from backend.app.core.database import SessionLocal
from backend.app.models import SoilImage, SoilRecord
from backend.app.schemas.soil_image import SoilImageResponse
from backend.app.services.image_processing import (
    analyze_soil_visuals,
    preprocess_soil_image,
    validate_soil_image,
)
from backend.app.services.storage import path_to_storage_key, resolve_storage_path

router = APIRouter(prefix="/api/soil-images", tags=["Soil Images"])

PROJECT_ROOT = Path(__file__).resolve().parents[3]
UPLOAD_DIR = PROJECT_ROOT / "data" / "uploads" / "original"
PROCESSED_DIR = PROJECT_ROOT / "data" / "processed" / "images"


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def to_response(image: SoilImage) -> dict:
    filename = Path(image.image_path).name
    return {
        "image_id": image.image_id,
        "soil_id": image.soil_id,
        "original_filename": image.original_filename,
        "filename": filename,
        "image_path": image.image_path,
        "processed_image_path": image.processed_image_path,
        "width": image.width,
        "height": image.height,
        "processing_status": image.processing_status,
        "uploaded_at": image.uploaded_at,
    }


@router.post("/upload", response_model=SoilImageResponse, status_code=status.HTTP_201_CREATED)
async def upload_soil_image(
    file: UploadFile = File(...),
    soil_id: int | None = None,
    db: Session = Depends(get_db),
):
    if file.content_type not in {"image/jpeg", "image/png", "application/octet-stream"}:
        raise HTTPException(status_code=415, detail="Only JPEG and PNG images are supported.")

    if soil_id is not None and db.get(SoilRecord, soil_id) is None:
        raise HTTPException(status_code=404, detail="Associated soil record not found.")

    content = await file.read()
    max_size = settings.MAX_UPLOAD_SIZE_MB * 1024 * 1024

    try:
        image, image_format = validate_soil_image(content, max_size)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
    PROCESSED_DIR.mkdir(parents=True, exist_ok=True)
    unique_name = f"{uuid4().hex}{'.jpg' if image_format == 'JPEG' else '.png'}"
    original_path = UPLOAD_DIR / unique_name
    processed_path = PROCESSED_DIR / f"processed_{unique_name.rsplit('.', 1)[0]}.png"

    try:
        original_path.write_bytes(content)
        result = preprocess_soil_image(image, processed_path)

        stored = SoilImage(
            soil_id=soil_id,
            original_filename=Path(file.filename or "upload").name,
            image_name=unique_name,
            image_path=path_to_storage_key(original_path),
            processed_image_path=path_to_storage_key(processed_path),
            width=image.width,
            height=image.height,
            processing_status=result["processing_status"],
        )
        db.add(stored)
        db.commit()
        db.refresh(stored)
    except Exception as exc:
        db.rollback()
        for path in (original_path, processed_path):
            path.unlink(missing_ok=True)
        raise HTTPException(status_code=500, detail="Image processing or metadata persistence failed.") from exc

    return to_response(stored)


@router.get("/", response_model=list[SoilImageResponse])
def list_soil_images(
    limit: int = Query(default=100, ge=1, le=500),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
):
    images = (
        db.query(SoilImage)
        .order_by(SoilImage.uploaded_at.desc(), SoilImage.image_id.desc())
        .offset(offset)
        .limit(limit)
        .all()
    )
    return [to_response(image) for image in images]


@router.get("/{image_id}", response_model=SoilImageResponse)
def get_soil_image(image_id: int, db: Session = Depends(get_db)):
    image = db.get(SoilImage, image_id)
    if not image:
        raise HTTPException(status_code=404, detail="Soil image not found.")
    return to_response(image)


@router.get("/{image_id}/visual-analysis")
def get_soil_image_visual_analysis(image_id: int, db: Session = Depends(get_db)):
    """Run computer vision color and texture analysis on a stored soil image."""
    image = db.get(SoilImage, image_id)
    if not image:
        raise HTTPException(status_code=404, detail="Soil image not found.")

    path = resolve_storage_path(image.image_path)
    if not path or not path.is_file():
        # Fall back to processed path if original is missing
        path = resolve_storage_path(image.processed_image_path)
    if not path or not path.is_file():
        raise HTTPException(status_code=404, detail="Image file not found on disk.")

    try:
        analysis = analyze_soil_visuals(path)
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Visual analysis failed: {str(exc)}") from exc

    return {
        "image_id": image.image_id,
        "soil_id": image.soil_id,
        "original_filename": image.original_filename,
        "analysis": analysis,
    }


@router.get("/{image_id}/file")
def get_soil_image_file(
    image_id: int,
    variant: str = Query("original", pattern="^(original|processed)$"),
    db: Session = Depends(get_db),
):
    image = db.get(SoilImage, image_id)
    if not image:
        raise HTTPException(status_code=404, detail="Soil image not found.")

    stored_path = image.image_path if variant == "original" else image.processed_image_path
    if not stored_path:
        raise HTTPException(status_code=404, detail=f"{variant.title()} image file is unavailable.")

    path = resolve_storage_path(stored_path)
    if path is None:
        raise HTTPException(status_code=404, detail="Stored image path is invalid.")
    if not path.is_file():
        raise HTTPException(status_code=404, detail="Stored image file was not found.")
    return FileResponse(path)


@router.delete("/{image_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_soil_image(image_id: int, db: Session = Depends(get_db)):
    image = db.get(SoilImage, image_id)
    if not image:
        raise HTTPException(status_code=404, detail="Soil image not found.")

    original_path = resolve_storage_path(image.image_path)
    processed_path = resolve_storage_path(image.processed_image_path)

    db.delete(image)
    try:
        db.commit()
    except Exception as exc:
        db.rollback()
        raise HTTPException(status_code=500, detail="Failed to delete image metadata.") from exc

    for path in (original_path, processed_path):
        if path and path.is_file():
            path.unlink(missing_ok=True)
