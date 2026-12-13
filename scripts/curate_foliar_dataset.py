"""Download, verify, deduplicate, and split real multi-crop foliar NPK deficiency datasets.

Curates genuine human/agronomist-annotated foliar nutrient-deficiency RGB photos from:
1. DigiGreen/Crop_Disease_Images (CC-BY-4.0, India smallholder field photos reviewed by agronomists)
2. andandandand/lettuce-npk-dataset (close-range Lettuce NPK deficiencies: -N, -P, -K, FN)
3. herdifariz/coffee-deficiency (Coffee leaf nutrient deficiencies: nitrogen-N, phosphorus-P, potasium-K, healthy)

Writes clean verified JPEGs under `data/external/foliar_npk/<class_slug>/` and generates
a deduplicated, SHA-256 checksummed, stratified train/validation/test manifest at
`data/labels/foliar_manifest.json`.
"""

from __future__ import annotations

import concurrent.futures
import hashlib
import io
import json
import random
import urllib.parse
from collections import Counter, defaultdict
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import httpx
import pandas as pd
from PIL import Image, ImageOps

PROJECT_ROOT = Path(__file__).resolve().parents[1]
FOLIAR_ROOT = PROJECT_ROOT / "data" / "external" / "foliar_npk"
MANIFEST_PATH = PROJECT_ROOT / "data" / "labels" / "foliar_manifest.json"

FOLIAR_CLASSES = [
    "Healthy",
    "Nitrogen Deficiency (N)",
    "Phosphorus Deficiency (P)",
    "Potassium Deficiency (K)",
]

CLASS_SLUGS = {
    "Healthy": "healthy",
    "Nitrogen Deficiency (N)": "nitrogen_deficiency",
    "Phosphorus Deficiency (P)": "phosphorus_deficiency",
    "Potassium Deficiency (K)": "potassium_deficiency",
}


def _sha256_bytes(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def _save_verified_jpeg(raw_bytes: bytes, dest_path: Path, max_side: int = 1024) -> dict[str, Any]:
    with Image.open(io.BytesIO(raw_bytes)) as im:
        im.verify()
    with Image.open(io.BytesIO(raw_bytes)) as im:
        rgb = ImageOps.exif_transpose(im).convert("RGB")
        if max(rgb.width, rgb.height) > max_side:
            rgb.thumbnail((max_side, max_side), Image.Resampling.LANCZOS)
        dest_path.parent.mkdir(parents=True, exist_ok=True)
        buf = io.BytesIO()
        rgb.save(buf, format="JPEG", quality=92)
        out_bytes = buf.getvalue()
        dest_path.write_bytes(out_bytes)
        return {
            "width": rgb.width,
            "height": rgb.height,
            "sha256": _sha256_bytes(out_bytes),
        }


def _download_worker(item: dict[str, Any]) -> dict[str, Any] | None:
    dest: Path = item["dest"]
    if dest.is_file() and dest.stat().st_size > 500:
        try:
            data = dest.read_bytes()
            with Image.open(io.BytesIO(data)) as im:
                im.verify()
            with Image.open(io.BytesIO(data)) as im:
                w, h = im.size
            return {**item, "width": w, "height": h, "sha256": _sha256_bytes(data)}
        except Exception:
            dest.unlink(missing_ok=True)

    try:
        r = httpx.get(item["url"], timeout=25, follow_redirects=True)
        if r.status_code != 200 or len(r.content) < 500:
            return None
        info = _save_verified_jpeg(r.content, dest)
        return {**item, **info}
    except Exception:
        return None


def _collect_download_specs() -> list[dict[str, Any]]:
    specs: list[dict[str, Any]] = []

    # 1. DigiGreen India Farmer Crop Photos (CC-BY-4.0)
    dg_csv = httpx.get(
        "https://huggingface.co/datasets/DigiGreen/Crop_Disease_Images/resolve/main/annotations.csv",
        timeout=25,
        follow_redirects=True,
    )
    dg_csv.raise_for_status()
    df_dg = pd.read_csv(io.StringIO(dg_csv.text))
    dg_map = {
        "Healthy": "Healthy",
        "Nitrogen Deficiency": "Nitrogen Deficiency (N)",
        "Phosphorus Deficiency": "Phosphorus Deficiency (P)",
        "Potassium Deficiency": "Potassium Deficiency (K)",
    }
    healthy_taken = 0
    seen_dg_files: set[str] = set()
    for _, row in df_dg.sort_values("image_file").iterrows():
        diag = str(row.get("diagnosis", "")).strip()
        img_file = str(row.get("image_file", "")).strip()
        if diag not in dg_map or not img_file or img_file in seen_dg_files:
            continue
        cls = dg_map[diag]
        if cls == "Healthy":
            if healthy_taken >= 120:
                continue
            healthy_taken += 1
        seen_dg_files.add(img_file)
        slug = CLASS_SLUGS[cls]
        stem = Path(img_file).stem
        specs.append({
            "image_id": f"digigreen_{stem}",
            "source_dataset_id": "digigreen_india",
            "source_url": "https://huggingface.co/datasets/DigiGreen/Crop_Disease_Images",
            "license": "CC-BY-4.0",
            "crop": str(row.get("crop") or "Multi-Crop"),
            "label": cls,
            "url": f"https://huggingface.co/datasets/DigiGreen/Crop_Disease_Images/resolve/main/{img_file}",
            "dest": FOLIAR_ROOT / slug / f"digigreen_{stem}.jpg",
        })

    # 2. Lettuce NPK Dataset (train + test)
    lettuce_map = {
        0: "Potassium Deficiency (K)",
        1: "Nitrogen Deficiency (N)",
        2: "Phosphorus Deficiency (P)",
        3: "Healthy",
    }
    for split_name in ("train", "test"):
        offset = 0
        while True:
            resp = httpx.get(
                "https://datasets-server.huggingface.co/rows",
                params={"dataset": "andandandand/lettuce-npk-dataset", "config": "default", "split": split_name, "offset": offset, "length": 100},
                timeout=25,
            )
            if resp.status_code != 200:
                break
            rows = resp.json().get("rows", [])
            if not rows:
                break
            for r in rows:
                row_idx = r["row_idx"]
                lbl_idx = r["row"]["label"]
                img_src = r["row"]["image"]["src"]
                cls = lettuce_map.get(lbl_idx)
                if not cls or not img_src:
                    continue
                slug = CLASS_SLUGS[cls]
                specs.append({
                    "image_id": f"lettuce_{split_name}_{row_idx:03d}",
                    "source_dataset_id": "lettuce_npk",
                    "source_url": "https://huggingface.co/datasets/andandandand/lettuce-npk-dataset",
                    "license": "Open Research (HuggingFace)",
                    "crop": "Lettuce",
                    "label": cls,
                    "url": img_src,
                    "dest": FOLIAR_ROOT / slug / f"lettuce_{split_name}_{row_idx:03d}.jpg",
                })
            offset += len(rows)

    # 3. Coffee Nutrient Deficiency Dataset
    sibs = httpx.get("https://huggingface.co/api/datasets/herdifariz/coffee-deficiency", timeout=20).json().get("siblings", [])
    coffee_map = {
        "healthy/": ("Healthy", 50),
        "nitrogen-N/": ("Nitrogen Deficiency (N)", 100),
        "phosphorus-P/": ("Phosphorus Deficiency (P)", 120),
        "potasium-K/": ("Potassium Deficiency (K)", 100),
    }
    for prefix, (cls, cap) in coffee_map.items():
        files = sorted(s["rfilename"] for s in sibs if s["rfilename"].startswith(prefix))[:cap]
        slug = CLASS_SLUGS[cls]
        for idx, rf in enumerate(files):
            encoded = urllib.parse.quote(rf, safe="/")
            specs.append({
                "image_id": f"coffee_{slug}_{idx:03d}",
                "source_dataset_id": "coffee_deficiency",
                "source_url": "https://huggingface.co/datasets/herdifariz/coffee-deficiency",
                "license": "Open Research (HuggingFace)",
                "crop": "Coffee",
                "label": cls,
                "url": f"https://huggingface.co/datasets/herdifariz/coffee-deficiency/resolve/main/{encoded}",
                "dest": FOLIAR_ROOT / slug / f"coffee_{slug}_{idx:03d}.jpg",
            })

    return specs


def curate_foliar_datasets(seed: int = 42) -> dict[str, Any]:
    specs = _collect_download_specs()
    print(f"Downloading / verifying {len(specs)} foliar candidate images...")

    downloaded: list[dict[str, Any]] = []
    with concurrent.futures.ThreadPoolExecutor(max_workers=10) as pool:
        for res in pool.map(_download_worker, specs):
            if res is not None:
                downloaded.append(res)

    # Deduplicate by SHA-256
    seen_hashes: set[str] = set()
    records: list[dict[str, Any]] = []
    for item in downloaded:
        digest = item["sha256"]
        if digest in seen_hashes:
            continue
        seen_hashes.add(digest)
        records.append({
            "image_id": item["image_id"],
            "source_dataset_id": item["source_dataset_id"],
            "source": item["source_url"],
            "license": item["license"],
            "crop": item["crop"],
            "filename": Path(item["dest"]).relative_to(PROJECT_ROOT).as_posix(),
            "label": item["label"],
            "width": item["width"],
            "height": item["height"],
            "sha256": digest,
            "valid": True,
            "split": None,
        })

    # Stratified deterministic 70 / 15 / 15 split per (source_dataset_id, label)
    rng = random.Random(seed)
    strata: dict[tuple[str, str], list[dict[str, Any]]] = defaultdict(list)
    for rec in records:
        strata[(rec["source_dataset_id"], rec["label"])].append(rec)

    for key in sorted(strata.keys()):
        bucket = sorted(strata[key], key=lambda r: r["image_id"])
        rng.shuffle(bucket)
        n = len(bucket)
        n_train = max(1, round(n * 0.70))
        n_val = max(1, round(n * 0.15)) if n >= 3 else 0
        if n_train + n_val >= n and n >= 3:
            n_train = max(1, n - 2)
            n_val = 1
        elif n_train >= n and n == 2:
            n_train = 1
            n_val = 0
        for idx, rec in enumerate(bucket):
            if idx < n_train:
                rec["split"] = "train"
            elif idx < n_train + n_val:
                rec["split"] = "validation"
            else:
                rec["split"] = "test"

    class_counts = Counter(r["label"] for r in records)
    split_counts = Counter(r["split"] for r in records)
    source_counts = Counter(r["source_dataset_id"] for r in records)

    manifest = {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "seed": seed,
        "total_images": len(records),
        "classes": FOLIAR_CLASSES,
        "class_counts": dict(class_counts),
        "split_counts": dict(split_counts),
        "source_counts": dict(source_counts),
        "records": records,
    }
    MANIFEST_PATH.parent.mkdir(parents=True, exist_ok=True)
    MANIFEST_PATH.write_text(json.dumps(manifest, indent=2), encoding="utf-8")
    return {
        "total_images": manifest["total_images"],
        "class_counts": manifest["class_counts"],
        "split_counts": manifest["split_counts"],
        "source_counts": manifest["source_counts"],
    }


if __name__ == "__main__":
    summary = curate_foliar_datasets()
    print(json.dumps(summary, indent=2))
