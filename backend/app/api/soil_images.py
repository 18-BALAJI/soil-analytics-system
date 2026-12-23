from pathlib import Path
from uuid import uuid4

from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile, status
from fastapi.responses import FileResponse, Response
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
from backend.app.services.ml import (
    generate_gradcam_overlay,
    generate_soil_saliency_heatmap,
    predict_soil_cnn,
)
from backend.app.services.storage import (
    delete_from_cloud_if_configured,
    mirror_to_cloud_if_configured,
    path_to_storage_key,
    persist_soil_image_blobs,
    resolve_storage_path,
    restore_soil_image_blob,
    retrieve_from_cloud_if_configured,
)
from backend.app.core.auth_dependencies import CurrentUser, get_current_user

router = APIRouter(prefix="/api/soil-images", tags=["Soil Images"], dependencies=[Depends(get_current_user)])

PROJECT_ROOT = Path(__file__).resolve().parents[3]
UPLOAD_DIR = PROJECT_ROOT / "data" / "uploads" / "original"
PROCESSED_DIR = PROJECT_ROOT / "data" / "processed" / "images"
CORRECTED_DIR = PROJECT_ROOT / "data" / "processed" / "corrected"
SEGMENTED_DIR = PROJECT_ROOT / "data" / "processed" / "segmented"
MASKS_DIR = PROJECT_ROOT / "data" / "processed" / "masks"


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def _can_see_all(user) -> bool:
    return bool({role.name for role in user.roles}.intersection({"ADMIN", "AGRONOMIST"}))


def _visible_image(db: Session, image_id: int, user):
    image = db.get(SoilImage, image_id)
    owns_linked_record = image and image.soil_id and db.query(SoilRecord.id).filter(
        SoilRecord.id == image.soil_id, SoilRecord.owner_id == user.id
    ).first()
    if not image or (not _can_see_all(user) and image.owner_id != user.id and not owns_linked_record):
        raise HTTPException(status_code=404, detail="Soil image not found.")
    return image


def _resolve_or_fetch_image_path(image: SoilImage, db: Session | None = None) -> Path:
    """Resolve original or processed soil image from local storage, DB blobs, or cloud fallback."""
    for variant, key in (("original", image.image_path), ("processed", image.processed_image_path)):
        if not key:
            continue
        candidate = resolve_storage_path(key)
        if candidate and candidate.is_file():
            return candidate
        if db is not None and candidate is not None:
            restored = restore_soil_image_blob(db, image.image_id, variant, candidate)
            if restored and restored.is_file():
                return restored
        fetched = retrieve_from_cloud_if_configured(key, candidate)
        if fetched and fetched.is_file():
            return fetched
    raise HTTPException(status_code=404, detail="Image file not found on disk.")


def _derived_artifact_paths(image: SoilImage) -> tuple[Path, Path, Path]:
    stem = Path(image.image_name or image.image_path).stem
    return (
        CORRECTED_DIR / f"corrected_{stem}.png",
        SEGMENTED_DIR / f"segmented_{stem}.png",
        MASKS_DIR / f"mask_{stem}.png",
    )


def to_response(image: SoilImage) -> dict:
    filename = Path(image.image_path).name
    corrected_path, segmented_path, mask_path = _derived_artifact_paths(image)
    has_corrected = corrected_path.is_file() or bool(image.processed_image_path)
    has_segmented = segmented_path.is_file()
    has_mask = mask_path.is_file()

    if image.processing_status == "processed_fallback":
        seg_status = "fallback_corrected"
    elif has_segmented:
        seg_status = "grabcut_segmented"
    else:
        seg_status = "legacy_processed"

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
        "segmentation_status": seg_status,
        "has_corrected": has_corrected,
        "has_segmented": has_segmented,
        "has_mask": has_mask,
        "uploaded_at": image.uploaded_at,
    }


@router.post("/upload", response_model=SoilImageResponse, status_code=status.HTTP_201_CREATED)
def upload_soil_image(
    user: CurrentUser,
    file: UploadFile = File(...),
    soil_id: int | None = None,
    db: Session = Depends(get_db),
):
    if file.content_type not in {"image/jpeg", "image/png", "application/octet-stream"}:
        raise HTTPException(status_code=415, detail="Only JPEG and PNG images are supported.")

    if soil_id is not None and db.get(SoilRecord, soil_id) is None:
        raise HTTPException(status_code=404, detail="Associated soil record not found.")
    if soil_id is not None:
        linked_record = db.get(SoilRecord, soil_id)
        if not _can_see_all(user) and linked_record.owner_id != user.id:
            raise HTTPException(status_code=404, detail="Associated soil record not found.")

    content = file.file.read()
    max_size = settings.MAX_UPLOAD_SIZE_MB * 1024 * 1024

    try:
        image, image_format = validate_soil_image(content, max_size)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
    PROCESSED_DIR.mkdir(parents=True, exist_ok=True)
    CORRECTED_DIR.mkdir(parents=True, exist_ok=True)
    SEGMENTED_DIR.mkdir(parents=True, exist_ok=True)
    MASKS_DIR.mkdir(parents=True, exist_ok=True)

    stem = uuid4().hex
    unique_name = f"{stem}{'.jpg' if image_format == 'JPEG' else '.png'}"
    original_path = UPLOAD_DIR / unique_name
    processed_path = PROCESSED_DIR / f"processed_{stem}.png"
    corrected_path = CORRECTED_DIR / f"corrected_{stem}.png"
    segmented_path = SEGMENTED_DIR / f"segmented_{stem}.png"
    mask_path = MASKS_DIR / f"mask_{stem}.png"

    try:
        original_path.write_bytes(content)
        result = preprocess_soil_image(
            image,
            processed_path,
            corrected_path=corrected_path,
            segmented_path=segmented_path,
            mask_path=mask_path,
        )

        stored = SoilImage(
            soil_id=soil_id,
            owner_id=user.id,
            original_filename=Path(file.filename or "upload").name,
            image_name=unique_name,
            image_path=path_to_storage_key(original_path),
            processed_image_path=path_to_storage_key(processed_path),
            width=image.width,
            height=image.height,
            processing_status=result["processing_status"],
        )
        db.add(stored)
        db.flush()
        persist_soil_image_blobs(
            db,
            stored.image_id,
            {
                "original": original_path,
                "processed": processed_path,
                "corrected": corrected_path,
                "segmented": segmented_path,
                "mask": mask_path,
            },
        )
        db.commit()
        db.refresh(stored)
        mirror_to_cloud_if_configured(original_path, stored.image_path)
        mirror_to_cloud_if_configured(processed_path, stored.processed_image_path)
    except Exception as exc:
        db.rollback()
        for path in (original_path, processed_path, corrected_path, segmented_path, mask_path):
            path.unlink(missing_ok=True)
        raise HTTPException(status_code=500, detail="Image processing or metadata persistence failed.") from exc

    return to_response(stored)


@router.get("/", response_model=list[SoilImageResponse])
def list_soil_images(
    user: CurrentUser,
    limit: int = Query(default=100, ge=1, le=500),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
):
    query = db.query(SoilImage)
    if not _can_see_all(user):
        query = query.outerjoin(SoilRecord, SoilRecord.id == SoilImage.soil_id).filter(
            (SoilImage.owner_id == user.id) | (SoilRecord.owner_id == user.id)
        )
    images = (
        query
        .order_by(SoilImage.uploaded_at.desc(), SoilImage.image_id.desc())
        .offset(offset)
        .limit(limit)
        .all()
    )
    return [to_response(image) for image in images]


@router.get("/{image_id}", response_model=SoilImageResponse)
def get_soil_image(image_id: int, user: CurrentUser, db: Session = Depends(get_db)):
    return to_response(_visible_image(db, image_id, user))


@router.get("/{image_id}/visual-analysis")
def get_soil_image_visual_analysis(image_id: int, user: CurrentUser, db: Session = Depends(get_db)):
    """Run computer vision color and texture analysis on a stored soil image."""
    image = _visible_image(db, image_id, user)
    path = _resolve_or_fetch_image_path(image, db=db)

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


@router.get("/{image_id}/explain-heatmap")
def get_soil_image_saliency_heatmap(image_id: int, user: CurrentUser, db: Session = Depends(get_db)):
    """Return an OpenCV texture/humus saliency heatmap PNG overlay (224x224)."""
    image = _visible_image(db, image_id, user)
    path = _resolve_or_fetch_image_path(image, db=db)
    try:
        png_bytes = generate_soil_saliency_heatmap(path)
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Heatmap generation failed: {str(exc)}") from exc
    return Response(
        content=png_bytes,
        media_type="image/png",
        headers={"X-Explainability-Method": "opencv_texture_saliency"},
    )


@router.get("/{image_id}/cnn-predict")
def get_soil_image_cnn_prediction(image_id: int, user: CurrentUser, db: Session = Depends(get_db)):
    """Classify soil particle-size grading from a stored soil image using the trained PyTorch CNN."""
    image = _visible_image(db, image_id, user)
    path = _resolve_or_fetch_image_path(image, db=db)
    try:
        result = predict_soil_cnn(path)
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"CNN inference failed: {str(exc)}") from exc
    return {
        "image_id": image.image_id,
        "soil_id": image.soil_id,
        "original_filename": image.original_filename,
        **result,
    }


@router.get("/{image_id}/gradcam")
def get_soil_image_gradcam(image_id: int, user: CurrentUser, db: Session = Depends(get_db)):
    """Return a genuine PyTorch Grad-CAM heatmap PNG overlay for the final CNN conv layer."""
    image = _visible_image(db, image_id, user)
    path = _resolve_or_fetch_image_path(image, db=db)
    try:
        result = generate_gradcam_overlay(path)
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Grad-CAM generation failed: {str(exc)}") from exc
    if not result.get("available") or not result.get("png_bytes"):
        raise HTTPException(
            status_code=503,
            detail="Trained CNN checkpoint is not available for Grad-CAM generation.",
        )
    return Response(
        content=result["png_bytes"],
        media_type="image/png",
        headers={
            "X-Explainability-Method": str(result.get("method", "pytorch_grad_cam")),
            "X-Predicted-Class": str(result.get("predicted_class") or ""),
            "X-Confidence": str(result.get("confidence") or ""),
        },
    )


@router.get("/{image_id}/file")
def get_soil_image_file(
    image_id: int,
    user: CurrentUser,
    variant: str = Query("original", pattern="^(original|processed|corrected|segmented|mask)$"),
    db: Session = Depends(get_db),
):
    image = _visible_image(db, image_id, user)

    corrected_path, segmented_path, mask_path = _derived_artifact_paths(image)

    if variant == "corrected":
        restored = restore_soil_image_blob(db, image.image_id, "corrected", corrected_path)
        if restored and restored.is_file():
            return FileResponse(restored)
        variant = "processed"
    elif variant == "segmented":
        restored_seg = restore_soil_image_blob(db, image.image_id, "segmented", segmented_path)
        if restored_seg and restored_seg.is_file():
            return FileResponse(restored_seg)
        restored_corr = restore_soil_image_blob(db, image.image_id, "corrected", corrected_path)
        if restored_corr and restored_corr.is_file():
            return FileResponse(restored_corr)
        variant = "processed"
    elif variant == "mask":
        restored_mask = restore_soil_image_blob(db, image.image_id, "mask", mask_path)
        if restored_mask and restored_mask.is_file():
            return FileResponse(restored_mask)
        raise HTTPException(status_code=404, detail="Foreground mask file is unavailable.")

    stored_path = image.image_path if variant == "original" else image.processed_image_path
    if not stored_path:
        raise HTTPException(status_code=404, detail=f"{variant.title()} image file is unavailable.")

    path = resolve_storage_path(stored_path)
    if path is None:
        raise HTTPException(status_code=404, detail="Stored image path is invalid.")
    if not path.is_file():
        restored_primary = restore_soil_image_blob(db, image.image_id, variant, path)
        if restored_primary is not None and restored_primary.is_file():
            path = restored_primary
        else:
            fetched = retrieve_from_cloud_if_configured(stored_path, path)
            if fetched is not None and fetched.is_file():
                path = fetched
            else:
                raise HTTPException(status_code=404, detail="Stored image file was not found.")
    return FileResponse(path)


@router.delete("/{image_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_soil_image(image_id: int, user: CurrentUser, db: Session = Depends(get_db)):
    image = _visible_image(db, image_id, user)

    original_path = resolve_storage_path(image.image_path)
    processed_path = resolve_storage_path(image.processed_image_path)
    corrected_path, segmented_path, mask_path = _derived_artifact_paths(image)

    db.delete(image)
    try:
        db.commit()
    except Exception as exc:
        db.rollback()
        raise HTTPException(status_code=500, detail="Failed to delete image metadata.") from exc

    for key in (image.image_path, image.processed_image_path):
        delete_from_cloud_if_configured(key)
    for path in (original_path, processed_path, corrected_path, segmented_path, mask_path):
        if path and path.is_file():
            path.unlink(missing_ok=True)
