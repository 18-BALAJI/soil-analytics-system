"""Datasets & Curation Manifest API."""

from __future__ import annotations

import csv
import json
import re
from pathlib import Path
from typing import Any

from fastapi import APIRouter, HTTPException, Query
from fastapi.responses import FileResponse

router = APIRouter(prefix="/api/datasets", tags=["Datasets"])

PROJECT_ROOT = Path(__file__).resolve().parents[3]
MANIFEST_PATH = PROJECT_ROOT / "data" / "labels" / "dataset_manifest.json"
EXTERNAL_DIR = PROJECT_ROOT / "data" / "external"
PSD_DIR = EXTERNAL_DIR / "zenodo_14725633"


def _load_manifest() -> dict[str, Any]:
    if not MANIFEST_PATH.is_file():
        raise HTTPException(
            status_code=404,
            detail="Dataset manifest not found. Run scripts/curate_soil_dataset.py first.",
        )
    try:
        return json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))
    except Exception as exc:
        raise HTTPException(status_code=500, detail="Failed to read dataset manifest.") from exc


@router.get("/manifest")
def get_dataset_manifest(
    include_records: bool = Query(default=False, description="Include full records array in response"),
):
    """Return curated dataset manifest metadata, provenance, and statistics."""
    data = _load_manifest()
    if include_records:
        return data
    return {
        "dataset": data.get("dataset"),
        "status": data.get("status"),
        "updated_at": data.get("updated_at"),
        "scientific_note": data.get("scientific_note"),
        "sources": data.get("sources", []),
        "evaluated_rejected_sources": data.get("evaluated_rejected_sources", []),
        "statistics": data.get("statistics", {}),
        "record_schema": data.get("record_schema", {}),
        "total_records": len(data.get("records", [])),
    }


@router.get("/statistics")
def get_dataset_statistics():
    """Return integrity, duplicate, split, and class distribution statistics."""
    data = _load_manifest()
    return {
        "dataset": data.get("dataset"),
        "status": data.get("status"),
        "updated_at": data.get("updated_at"),
        "statistics": data.get("statistics", {}),
    }


@router.get("/records")
def list_dataset_records(
    split: str | None = Query(default=None, pattern="^(train|validation|test)$"),
    sample_id: str | None = Query(default=None),
    has_label: bool | None = Query(default=None),
    limit: int = Query(default=50, ge=1, le=500),
    offset: int = Query(default=0, ge=0),
):
    """List curated dataset image records with split, sample, and label filters."""
    data = _load_manifest()
    records = data.get("records", [])

    if split is not None:
        records = [r for r in records if r.get("split") == split]
    if sample_id is not None:
        target = sample_id.strip().upper()
        records = [r for r in records if str(r.get("sample_id", "")).upper() == target]
    if has_label is True:
        records = [r for r in records if bool(r.get("label"))]
    elif has_label is False:
        records = [r for r in records if not r.get("label")]

    total = len(records)
    return {
        "total": total,
        "limit": limit,
        "offset": offset,
        "records": records[offset : offset + limit],
    }


@router.get("/samples/{sample_id}/psd")
def get_sample_psd_curve(sample_id: str):
    """Return laboratory particle-size distribution (PSD) curve and linked curated images for a physical sample."""
    cleaned_id = sample_id.strip()
    if not re.fullmatch(r"[A-Za-z0-9_-]+", cleaned_id):
        raise HTTPException(status_code=400, detail="Invalid sample_id format.")

    data = _load_manifest()
    matching_images = [
        {
            "image_id": r.get("image_id"),
            "filename": r.get("filename"),
            "split": r.get("split"),
            "width": r.get("width"),
            "height": r.get("height"),
        }
        for r in data.get("records", [])
        if str(r.get("sample_id", "")).upper() == cleaned_id.upper()
    ]

    csv_path = (PSD_DIR / f"{cleaned_id}.csv").resolve()
    try:
        csv_path.relative_to(PSD_DIR.resolve())
    except ValueError as exc:
        raise HTTPException(status_code=400, detail="Invalid sample path.") from exc

    if not csv_path.is_file() and not matching_images:
        raise HTTPException(status_code=404, detail=f"Sample '{cleaned_id}' not found.")

    psd_points: list[dict[str, float]] = []
    if csv_path.is_file():
        with csv_path.open("r", encoding="utf-8", newline="") as fh:
            reader = csv.DictReader(fh)
            for row in reader:
                if "diam" in row and "finer" in row:
                    psd_points.append(
                        {
                            "diameter_mm": float(row["diam"]),
                            "finer_percent": float(row["finer"]),
                        }
                    )

    return {
        "sample_id": cleaned_id,
        "psd_available": bool(psd_points),
        "psd_points": psd_points,
        "images": matching_images,
    }


@router.get("/images/{image_id}/file")
def get_curated_image_file(image_id: str):
    """Serve a curated dataset image file safely from data/external."""
    data = _load_manifest()
    rec = next((r for r in data.get("records", []) if r.get("image_id") == image_id), None)
    if not rec:
        raise HTTPException(status_code=404, detail="Curated image record not found.")

    rel_path = rec.get("filename")
    if not rel_path:
        raise HTTPException(status_code=404, detail="Image file path missing in manifest.")

    resolved = (PROJECT_ROOT / rel_path).resolve()
    try:
        resolved.relative_to(EXTERNAL_DIR.resolve())
    except ValueError as exc:
        raise HTTPException(status_code=403, detail="Access outside external dataset directory denied.") from exc

    if not resolved.is_file():
        raise HTTPException(status_code=404, detail="Image file not found on disk.")

    return FileResponse(resolved)
