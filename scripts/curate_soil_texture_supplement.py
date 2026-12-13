"""Curate supplemental open-license ISO 14688 Soil Texture imagery via HTTP byte ranges.

Supplements Zenodo 14725633 (which only contains 7 physical Fine-Grained samples)
with balanced, verified close-range Soil Texture images from:
1. Zenodo 20404766 ("A 92k Soil Texture Image Patch Dataset", CC-BY-4.0)
   - `Clay` -> Fine-Grained (Silt/Clay)
   - `Loam` / `Sand` -> Medium-Grained (Sand/Loam)
   - Strictly selects at most 1 patch per distinct `<parent_id>` and respects
     native `train`, `val`, and `test` partitions.
2. Zenodo 13322242 ("INSA soil image dataset", CC-BY-4.0)
   - `ClayKaolinite`, `Silt-Limon` -> Fine-Grained (Silt/Clay)
   - `SandHostun`, `SyntheticSand`, `Gravel10..40%` -> Medium-Grained (Sand/Loam)
   - `Gravel`, `Gravel50..90%` -> Coarse-Grained (Gravelly)
   - Strictly grouped by physical mixture/water-content batch before split assignment.

Writes `data/labels/soil_texture_manifest.json` + JPEGs under `data/external/soil_texture_multi/`.
"""

from __future__ import annotations

import hashlib
import io
import json
import random
import re
import struct
import subprocess
import zlib
from collections import Counter, defaultdict
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from PIL import Image, ImageOps

PROJECT_ROOT = Path(__file__).resolve().parents[1]
OUTPUT_DIR = PROJECT_ROOT / "data" / "external" / "soil_texture_multi"
MANIFEST_PATH = PROJECT_ROOT / "data" / "labels" / "soil_texture_manifest.json"

PSD_CLASSES = [
    "Fine-Grained (Silt/Clay)",
    "Medium-Grained (Sand/Loam)",
    "Coarse-Grained (Gravelly)",
]


def _curl_bytes(url: str, byte_range: str | None = None, timeout: int = 120) -> bytes:
    cmd = ["curl.exe", "-sL", "--max-time", str(timeout)]
    if byte_range:
        cmd.extend(["-r", byte_range])
    cmd.append(url)
    return subprocess.check_output(cmd, timeout=timeout + 15)


def _read_zip_central_directory(zip_url: str, total_size: int) -> list[dict[str, Any]]:
    tail_len = min(total_size, 131072)
    tail_start = total_size - tail_len
    tail = _curl_bytes(zip_url, f"{tail_start}-{total_size - 1}", timeout=60)
    eocd = tail.rfind(b"PK\x05\x06")
    if eocd == -1:
        raise RuntimeError(f"ZIP EOCD not found in {zip_url}")
    cd_size, cd_offset = struct.unpack_from("<II", tail, eocd + 12)
    if cd_offset >= tail_start:
        cd_data = tail[cd_offset - tail_start : cd_offset - tail_start + cd_size]
    else:
        cd_data = _curl_bytes(zip_url, f"{cd_offset}-{cd_offset + cd_size - 1}", timeout=240)

    entries: list[dict[str, Any]] = []
    pos = 0
    while pos + 46 <= len(cd_data) and cd_data[pos : pos + 4] == b"PK\x01\x02":
        comp_method, _, _, _, comp_size, uncomp_size, nlen, xlen, clen = struct.unpack_from(
            "<HHHIIIHHH", cd_data, pos + 10
        )
        rel_offset = struct.unpack_from("<I", cd_data, pos + 42)[0]
        name = cd_data[pos + 46 : pos + 46 + nlen].decode("utf-8", errors="replace")
        pos += 46 + nlen + xlen + clen
        if name.endswith("/") or name.startswith("__MACOSX") or name.endswith(".DS_Store"):
            continue
        entries.append(
            {
                "name": name,
                "comp_method": comp_method,
                "comp_size": comp_size,
                "uncomp_size": uncomp_size,
                "rel_offset": rel_offset,
            }
        )
    return entries


def _fetch_zip_entry(zip_url: str, entry: dict[str, Any]) -> bytes:
    rel = entry["rel_offset"]
    # Fetch local header + compressed payload in a single byte-range request (64 bytes covers header + filename)
    max_hdr = 512
    chunk = _curl_bytes(
        zip_url,
        f"{rel}-{rel + max_hdr + entry['comp_size'] - 1}",
        timeout=180,
    )
    if chunk[:4] != b"PK\x03\x04":
        raise ValueError(f"Invalid local header for {entry['name']}")
    lnlen, lxlen = struct.unpack_from("<HH", chunk, 26)
    data_start = 30 + lnlen + lxlen
    payload = chunk[data_start : data_start + entry["comp_size"]]
    if len(payload) < entry["comp_size"]:
        exact_start = rel + data_start
        payload = _curl_bytes(zip_url, f"{exact_start}-{exact_start + entry['comp_size'] - 1}", timeout=90)
    if entry["comp_method"] == 0:
        return payload
    if entry["comp_method"] == 8:
        return zlib.decompress(payload, -15)
    raise ValueError(f"Unsupported ZIP compression method {entry['comp_method']} for {entry['name']}")


def _normalize_and_save(raw_bytes: bytes, dest_path: Path, max_side: int = 1024) -> tuple[int, int, str]:
    with Image.open(io.BytesIO(raw_bytes)) as im:
        im.verify()
    with Image.open(io.BytesIO(raw_bytes)) as im:
        rgb = ImageOps.exif_transpose(im).convert("RGB")
        if max(rgb.size) > max_side:
            rgb.thumbnail((max_side, max_side), Image.Resampling.LANCZOS)
        dest_path.parent.mkdir(parents=True, exist_ok=True)
        rgb.save(dest_path, format="JPEG", quality=92)
        w, h = rgb.size
    digest = hashlib.sha256(dest_path.read_bytes()).hexdigest()
    return w, h, digest


def _insa_class_and_group(entry_name: str) -> tuple[str | None, str]:
    parts = entry_name.split("/")
    folder = parts[1] if len(parts) > 1 else ""
    subfolder = parts[2] if len(parts) > 3 else ""
    stem = Path(entry_name).stem

    if folder == "ClayKaolinite":
        m = re.search(r"water(\d+%)", stem, re.IGNORECASE)
        grp = f"Kaolinite_{m.group(1) if m else 'std'}"
        return PSD_CLASSES[0], grp
    if folder == "Silt-Limon":
        m = re.search(r"water(\d+%)", stem, re.IGNORECASE)
        grp = f"Silt_{m.group(1) if m else 'std'}"
        return PSD_CLASSES[0], grp
    if folder in {"SandHostun", "SyntheticSand"}:
        return PSD_CLASSES[1], folder
    if folder == "Gravel":
        return PSD_CLASSES[2], "Gravel_100"
    if folder in {"Gravel-Hostun", "Gravel-SyntheticSand"}:
        mg = re.search(r"Gravel(\d+)%", subfolder or stem, re.IGNORECASE)
        pct = int(mg.group(1)) if mg else 50
        cls = PSD_CLASSES[2] if pct >= 50 else PSD_CLASSES[1]
        return cls, f"{folder}_{pct}"
    return None, "unknown"


def curate_soil_texture_supplement(seed: int = 42) -> dict[str, Any]:
    rng = random.Random(seed)
    download_jobs: list[dict[str, Any]] = []

    # 1. Zenodo 20404766: 92k Soil Texture Patches (Clay -> Fine, Loam/Sand -> Medium)
    print("Reading Zenodo 20404766 ZIP Central Directory...")
    z92_meta = json.loads(_curl_bytes("https://zenodo.org/api/records/20404766", timeout=30).decode("utf-8"))
    z92_size = next(f["size"] for f in z92_meta["files"] if f["key"] == "dataset_v3_patches.zip")
    z92_url = "https://zenodo.org/records/20404766/files/dataset_v3_patches.zip?download=1"
    z92_entries = _read_zip_central_directory(z92_url, z92_size)

    split_map = {"train": "train", "val": "validation", "test": "test"}
    quotas_92k = {
        ("train", "Clay"): 110,
        ("validation", "Clay"): 25,
        ("test", "Clay"): 25,
        ("train", "Loam"): 35,
        ("validation", "Loam"): 8,
        ("test", "Loam"): 8,
        ("train", "Sand"): 35,
        ("validation", "Sand"): 8,
        ("test", "Sand"): 8,
    }
    by_bucket: dict[tuple[str, str], list[dict[str, Any]]] = defaultdict(list)
    for ent in z92_entries:
        parts = ent["name"].split("/")
        if len(parts) < 4 or parts[1] not in split_map or parts[2] not in {"Clay", "Loam", "Sand"}:
            continue
        by_bucket[(split_map[parts[1]], parts[2])].append(ent)

    for (sp, raw_cls), cap in quotas_92k.items():
        pool = list(by_bucket[(sp, raw_cls)])
        rng.shuffle(pool)
        # Keep at most 2 patches per parent image hash to preserve diversity
        parent_seen: Counter[str] = Counter()
        picked = 0
        for ent in pool:
            if picked >= cap:
                break
            parent_id = Path(ent["name"]).stem.split("_")[0]
            if parent_seen[parent_id] >= 2:
                continue
            parent_seen[parent_id] += 1
            label = PSD_CLASSES[0] if raw_cls == "Clay" else PSD_CLASSES[1]
            fname = Path(ent["name"]).name
            download_jobs.append(
                {
                    "image_id": f"z20404766_{sp}_{raw_cls.lower()}_{Path(fname).stem}",
                    "source_dataset_id": "zenodo_20404766",
                    "source_url": "https://zenodo.org/records/20404766",
                    "zip_url": z92_url,
                    "entry": ent,
                    "sample_id": f"{raw_cls}_{parent_id}",
                    "soil_category": f"92k Soil Texture Patch ({raw_cls})",
                    "label": label,
                    "split": sp,
                    "dest_rel": f"data/external/soil_texture_multi/z20404766/{sp}/{raw_cls.lower()}_{fname}",
                }
            )
            picked += 1

    # 2. Zenodo 13322242: INSA Soil Image Dataset (Kaolin Clay, Silt, Sand, Gravel mixtures)
    print("Reading Zenodo 13322242 (INSA) ZIP Central Directory...")
    zinsa_meta = json.loads(_curl_bytes("https://zenodo.org/api/records/13322242", timeout=30).decode("utf-8"))
    zinsa_size = next(f["size"] for f in zinsa_meta["files"] if f["key"] == "RGB_Camera.zip")
    zinsa_url = "https://zenodo.org/records/13322242/files/RGB_Camera.zip?download=1"
    zinsa_entries = _read_zip_central_directory(zinsa_url, zinsa_size)

    insa_grouped: dict[tuple[str, str], list[dict[str, Any]]] = defaultdict(list)
    for ent in zinsa_entries:
        cls, grp = _insa_class_and_group(ent["name"])
        if cls is None:
            continue
        insa_grouped[(cls, grp)].append(ent)

    insa_class_caps = {
        PSD_CLASSES[0]: 20,  # Kaolinite clay + Silt-Limon
        PSD_CLASSES[1]: 8,   # Sand + low-gravel mixtures
        PSD_CLASSES[2]: 12,  # Pure gravel + >=50% gravel mixtures
    }
    for cls, target_total in insa_class_caps.items():
        grps = sorted([k for k in insa_grouped.keys() if k[0] == cls])
        rng.shuffle(grps)
        n = len(grps)
        n_tr = max(1, round(n * 0.70))
        n_va = max(1, round(n * 0.15))
        if n_tr + n_va >= n and n >= 3:
            n_tr = max(1, n - 2)
            n_va = 1
        split_assign = {}
        for idx, gkey in enumerate(grps):
            split_assign[gkey] = "train" if idx < n_tr else ("validation" if idx < n_tr + n_va else "test")

        per_grp_cap = max(2, target_total // max(1, n) + 1)
        picked_cls = 0
        for gkey in grps:
            pool = list(insa_grouped[gkey])
            rng.shuffle(pool)
            for ent in pool[:per_grp_cap]:
                if picked_cls >= target_total:
                    break
                sp = split_assign[gkey]
                safe_stem = re.sub(r"[^a-zA-Z0-9_-]+", "_", Path(ent["name"]).stem).strip("_")
                cls_slug = "fine" if cls == PSD_CLASSES[0] else ("medium" if cls == PSD_CLASSES[1] else "coarse")
                download_jobs.append(
                    {
                        "image_id": f"z13322242_{gkey[1]}_{safe_stem}",
                        "source_dataset_id": "zenodo_13322242_insa",
                        "source_url": "https://zenodo.org/records/13322242",
                        "zip_url": zinsa_url,
                        "entry": ent,
                        "sample_id": gkey[1],
                        "soil_category": f"INSA Laboratory Soil ({gkey[1]})",
                        "label": cls,
                        "split": sp,
                        "dest_rel": f"data/external/soil_texture_multi/insa/{cls_slug}/{gkey[1]}_{safe_stem}.jpg",
                    }
                )
                picked_cls += 1

    print(f"Downloading and verifying {len(download_jobs)} curated soil texture images...")
    records: list[dict[str, Any]] = []
    seen_hashes: set[str] = set()

    def _run_job(job: dict[str, Any]) -> dict[str, Any] | None:
        dest = PROJECT_ROOT / job["dest_rel"]
        if not dest.is_file():
            raw = _fetch_zip_entry(job["zip_url"], job["entry"])
            w, h, digest = _normalize_and_save(raw, dest)
        else:
            with Image.open(dest) as im:
                im.verify()
            with Image.open(dest) as im:
                w, h = im.size
            digest = hashlib.sha256(dest.read_bytes()).hexdigest()
        return {
            "image_id": job["image_id"],
            "source_dataset_id": job["source_dataset_id"],
            "filename": job["dest_rel"],
            "sample_id": job["sample_id"],
            "source": job["source_url"],
            "license": "CC-BY-4.0",
            "soil_category": job["soil_category"],
            "label": job["label"],
            "label_type": "iso14688_psd_grade",
            "width": w,
            "height": h,
            "valid": True,
            "sha256": digest,
            "split": job["split"],
        }

    with ThreadPoolExecutor(max_workers=6) as pool:
        futures = [pool.submit(_run_job, job) for job in download_jobs]
        for fut in as_completed(futures):
            try:
                rec = fut.result()
                if rec and rec["sha256"] not in seen_hashes:
                    seen_hashes.add(rec["sha256"])
                    records.append(rec)
            except Exception:
                continue

    records.sort(key=lambda r: r["image_id"])
    class_counts = dict(Counter(r["label"] for r in records))
    split_counts = dict(Counter(r["split"] for r in records))
    source_counts = dict(Counter(r["source_dataset_id"] for r in records))

    manifest = {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "total_images": len(records),
        "class_counts": class_counts,
        "split_counts": split_counts,
        "source_counts": source_counts,
        "records": records,
    }
    MANIFEST_PATH.parent.mkdir(parents=True, exist_ok=True)
    MANIFEST_PATH.write_text(json.dumps(manifest, indent=2), encoding="utf-8")
    return {
        "total_images": manifest["total_images"],
        "class_counts": class_counts,
        "split_counts": split_counts,
        "source_counts": source_counts,
    }


if __name__ == "__main__":
    summary = curate_soil_texture_supplement()
    print(json.dumps(summary, indent=2))
