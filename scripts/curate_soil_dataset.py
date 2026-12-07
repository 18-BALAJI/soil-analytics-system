"""Curate, validate, deduplicate, and sample-group split real soil image datasets.

Reads downloaded open-license datasets from `data/external/`:
- `zenodo_14725633` (Close range images of soils & particle size distributions,
  Soranzo & D'Souza 2025, CC-BY-4.0, DOI: 10.5281/zenodo.14725633)

Updates `data/labels/dataset_manifest.json` with verified provenance, SHA-256 checksums,
image integrity checks, duplicate checks, missing-label detection, class distributions,
and leakage-free sample-grouped train/validation/test splits.
"""

from __future__ import annotations

import hashlib
import json
import re
from collections import Counter, defaultdict
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from PIL import Image

PROJECT_ROOT = Path(__file__).resolve().parents[1]
EXTERNAL_DIR = PROJECT_ROOT / "data" / "external"
MANIFEST_PATH = PROJECT_ROOT / "data" / "labels" / "dataset_manifest.json"


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as fh:
        for chunk in iter(lambda: fh.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def inspect_image(path: Path) -> dict[str, Any]:
    """Validate image integrity and return dimensions/format without altering the file."""
    try:
        with Image.open(path) as img:
            img.verify()
        with Image.open(path) as img:
            width, height = img.size
            fmt = img.format
            mode = img.mode
        return {
            "valid": True,
            "width": int(width),
            "height": int(height),
            "format": fmt,
            "mode": mode,
            "error": None,
        }
    except Exception as exc:
        return {
            "valid": False,
            "width": None,
            "height": None,
            "format": None,
            "mode": None,
            "error": str(exc),
        }


def _assign_grouped_splits(
    records: list[dict[str, Any]],
    train_ratio: float = 0.70,
    val_ratio: float = 0.15,
    seed: int = 42,
) -> None:
    """Assign train/validation/test splits strictly grouped by (source_dataset, sample_id).

    Prevents multiple views of the same physical soil sample from entering different splits.
    """
    import random

    rng = random.Random(seed)
    group_map: dict[tuple[str, str], list[dict[str, Any]]] = defaultdict(list)
    for rec in records:
        group_key = (rec["source_dataset_id"], rec["sample_id"])
        group_map[group_key].append(rec)

    all_groups = sorted(group_map.keys())
    rng.shuffle(all_groups)

    n = len(all_groups)
    if n == 0:
        return
    if n == 1:
        splits = ["train"]
    elif n == 2:
        splits = ["train", "test"]
    else:
        n_train = max(1, round(n * train_ratio))
        n_val = max(1, round(n * val_ratio))
        if n_train + n_val >= n:
            n_train = max(1, n - 2)
            n_val = 1
        n_test = n - n_train - n_val
        splits = (["train"] * n_train) + (["validation"] * n_val) + (["test"] * n_test)

    for gkey, split_name in zip(all_groups, splits):
        for rec in group_map[gkey]:
            rec["split"] = split_name


def curate_datasets(seed: int = 42) -> dict[str, Any]:
    records: list[dict[str, Any]] = []
    sources: list[dict[str, Any]] = []

    z2_root = EXTERNAL_DIR / "zenodo_14725633"
    z2_zip = z2_root / "All_Photos.zip"
    z2_photos = z2_root / "photos"
    if z2_photos.is_dir():
        z2_imgs = sorted(
            {
                p.resolve(): p
                for p in z2_photos.rglob("*")
                if p.is_file() and p.suffix.lower() in {".jpg", ".jpeg", ".png"}
            }.values()
        )
        for img_path in z2_imgs:
            match = re.search(r"_([A-Z]\d{3})_", img_path.name)
            sample_code = match.group(1) if match else img_path.stem
            psd_csv = z2_root / f"{sample_code}.csv"
            label = f"PSD_Sample_{sample_code}" if psd_csv.is_file() else None
            info = inspect_image(img_path)
            digest = sha256_file(img_path)
            records.append(
                {
                    "image_id": f"z14725633_{img_path.stem}",
                    "source_dataset_id": "zenodo_14725633",
                    "filename": img_path.relative_to(PROJECT_ROOT).as_posix(),
                    "sample_id": sample_code,
                    "source": "https://zenodo.org/records/14725633",
                    "license": "CC-BY-4.0",
                    "soil_category": "Close-range soil with particle size distribution",
                    "label": label,
                    "label_type": "particle_size_distribution_sample_id",
                    "psd_csv": psd_csv.relative_to(PROJECT_ROOT).as_posix() if psd_csv.is_file() else None,
                    "collection_date": None,
                    "width": info["width"],
                    "height": info["height"],
                    "format": info["format"],
                    "valid": info["valid"],
                    "sha256": digest,
                    "split": None,
                }
            )
        sources.append(
            {
                "dataset_id": "zenodo_14725633",
                "name": "Close range images of soils and their particle size distributions",
                "source": "Zenodo",
                "doi": "10.5281/zenodo.14725633",
                "url": "https://zenodo.org/records/14725633",
                "license": "CC-BY-4.0",
                "attribution": "Soranzo, Enrico; D'Souza, Anand (2025)",
                "archive_sha256": sha256_file(z2_zip) if z2_zip.is_file() else None,
                "image_count": len(z2_imgs),
                "unique_sample_count": len({r["sample_id"] for r in records}),
                "original_labels": sorted({r["label"] for r in records if r["label"]}),
                "notes": (
                    "Close-range smartphone soil photographs (Motorola Edge & Samsung A52) "
                    "paired with 26 laboratory sieve/sedimentation particle-size CSV curves. "
                    "Sample H495 (1 image) lacks an accompanying PSD CSV and is flagged under missing_label_count. "
                    "Labels represent particle-size sample IDs, NOT NPK nutrient deficiencies."
                ),
            }
        )

    _assign_grouped_splits(records, seed=seed)

    hash_to_ids: dict[str, list[str]] = defaultdict(list)
    invalid_images: list[str] = []
    missing_labels: list[str] = []
    split_counts = Counter()
    class_dist = defaultdict(Counter)
    sample_splits: dict[tuple[str, str], set[str]] = defaultdict(set)
    dims: list[tuple[int, int]] = []

    for rec in records:
        hash_to_ids[rec["sha256"]].append(rec["image_id"])
        if not rec["valid"]:
            invalid_images.append(rec["image_id"])
        if not rec["label"]:
            missing_labels.append(rec["image_id"])
        if rec["split"]:
            split_counts[rec["split"]] += 1
            sample_splits[(rec["source_dataset_id"], rec["sample_id"])].add(rec["split"])
        class_dist[rec["source_dataset_id"]][rec["label"] or "MISSING"] += 1
        if rec["width"] and rec["height"]:
            dims.append((rec["width"], rec["height"]))

    duplicate_groups = [ids for ids in hash_to_ids.values() if len(ids) > 1]
    leakage_violations = [
        {"sample": f"{src}:{sid}", "splits": sorted(splits)}
        for (src, sid), splits in sample_splits.items()
        if len(splits) > 1
    ]

    dim_summary = {
        "min_width": min((d[0] for d in dims), default=None),
        "max_width": max((d[0] for d in dims), default=None),
        "min_height": min((d[1] for d in dims), default=None),
        "max_height": max((d[1] for d in dims), default=None),
    }

    manifest = {
        "dataset": "SoilSense AI soil image dataset",
        "status": "curated" if records else "pending",
        "updated_at": datetime.now(timezone.utc).isoformat(),
        "scientific_note": (
            "Curated image dataset provides close-range soil photographs and particle-size "
            "distribution curves only. It is NOT a nutrient (NPK) deficiency dataset."
        ),
        "evaluated_rejected_sources": [
            {
                "name": "atousarad/soil-classification-dataset (Zenodo 19410218)",
                "doi": "10.5281/zenodo.19410218",
                "reason": "Archive contained 400 Git LFS pointer text files rather than actual JPEG binary payloads.",
            },
            {
                "name": "SoilClass (Mendeley Data)",
                "doi": "10.17632/6mx34nshm4.1",
                "reason": "Automated API/download returned HTTP 403 Forbidden in this environment.",
            },
            {
                "name": "SoilHealthDB_V1 (USDA-NRCS / Virginia Tech)",
                "url": "https://github.com/jinshijian/SoilHealthDB",
                "reason": "Tabular meta-analysis has mixed incompatible units across literature, no moisture column, and no agronomist-reviewed NPK deficiency labels.",
            },
        ],
        "sources": sources,
        "statistics": {
            "total_images": len(records),
            "valid_images": len(records) - len(invalid_images),
            "invalid_image_count": len(invalid_images),
            "duplicate_sha256_groups": len(duplicate_groups),
            "duplicate_image_ids": duplicate_groups,
            "missing_label_count": len(missing_labels),
            "missing_label_image_ids": missing_labels,
            "sample_split_leakage_count": len(leakage_violations),
            "split_distribution": dict(split_counts),
            "dimensions": dim_summary,
            "class_distribution": {k: dict(v) for k, v in class_dist.items()},
        },
        "record_schema": {
            "image_id": "",
            "source_dataset_id": "",
            "filename": "",
            "sample_id": "",
            "source": "",
            "license": "",
            "soil_category": "",
            "label": "",
            "label_type": "",
            "collection_date": "",
            "width": 0,
            "height": 0,
            "sha256": "",
            "split": "train|validation|test",
        },
        "records": records,
    }

    MANIFEST_PATH.parent.mkdir(parents=True, exist_ok=True)
    MANIFEST_PATH.write_text(json.dumps(manifest, indent=2), encoding="utf-8")
    return manifest


def validate_manifest(manifest_path: Path = MANIFEST_PATH) -> dict[str, Any]:
    data = json.loads(manifest_path.read_text(encoding="utf-8"))
    stats = data.get("statistics", {})
    return {
        "status": data.get("status"),
        "sources_count": len(data.get("sources", [])),
        "total_images": stats.get("total_images", 0),
        "valid_images": stats.get("valid_images", 0),
        "invalid_image_count": stats.get("invalid_image_count", 0),
        "duplicate_sha256_groups": stats.get("duplicate_sha256_groups", 0),
        "missing_label_count": stats.get("missing_label_count", 0),
        "sample_split_leakage_count": stats.get("sample_split_leakage_count", 0),
        "split_distribution": stats.get("split_distribution", {}),
        "dimensions": stats.get("dimensions", {}),
    }


if __name__ == "__main__":
    curate_datasets(seed=42)
    print(json.dumps(validate_manifest(), indent=2))
