"""Curate and validate genuine laboratory Soil Fertility dataset.

Downloads the 1,288-row Indian Laboratory Soil Quality & Fertility dataset
(originating from Mendeley Data / Indian Soil Health Card chemistry records,
mirrored in NouraAlgohary/Soil-Quality-Fertility-Prediction), removes 408
exact duplicate rows to prevent train/test data leakage, converts units to
the SoilSense canonical chemical units:
- nitrogen: available N in mg/kg (kg/ha / 2.24)
- phosphorus: available P in mg/kg (kg/ha / 2.24)
- potassium: exchangeable K in mg/kg (kg/ha / 2.24)
- ph: Soil reaction pH (0-14)
- organic_matter: Organic Matter % via Van Bemmelen conversion (OC% * 1.724)
- fertility_grade: 0 -> Low Fertility, 1 -> Medium Fertility, 2 -> High Fertility

Writes:
- `data/external/soil_fertility/soil_fertility_curated.csv`
- `data/labels/soil_fertility_manifest.json`
"""

from __future__ import annotations

import hashlib
import io
import json
import urllib.request
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import pandas as pd
from sklearn.model_selection import train_test_split

PROJECT_ROOT = Path(__file__).resolve().parents[1]
OUTPUT_DIR = PROJECT_ROOT / "data" / "external" / "soil_fertility"
CURATED_CSV_PATH = OUTPUT_DIR / "soil_fertility_curated.csv"
MANIFEST_PATH = PROJECT_ROOT / "data" / "labels" / "soil_fertility_manifest.json"

RAW_DATA_URL = (
    "https://raw.githubusercontent.com/NouraAlgohary/"
    "Soil-Quality-Fertility-Prediction/main/Data/Raw%20Data.csv"
)

FERTILITY_LABEL_MAP = {
    0: "Low Fertility",
    1: "Medium Fertility",
    2: "High Fertility",
}


def curate_soil_fertility_dataset(seed: int = 42) -> dict[str, Any]:
    """Download, deduplicate, convert units, and split verified lab soil fertility data."""
    req = urllib.request.Request(RAW_DATA_URL, headers={"User-Agent": "SoilSense/1.0"})
    with urllib.request.urlopen(req, timeout=30) as resp:
        raw_bytes = resp.read()

    raw_df = pd.read_csv(io.BytesIO(raw_bytes))
    raw_rows = int(len(raw_df))

    # Critical leakage prevention: drop exact duplicate laboratory records
    dedup_df = raw_df.drop_duplicates().reset_index(drop=True)
    duplicates_removed = raw_rows - int(len(dedup_df))

    # Convert kg/ha -> mg/kg (15 cm furrow slice factor 2.24) & OC% -> OM% (1.724)
    curated = pd.DataFrame(
        {
            "sample_id": [f"SHC-IND-{i + 1:04d}" for i in range(len(dedup_df))],
            "nitrogen": (pd.to_numeric(dedup_df["N"], errors="coerce") / 2.24).round(2),
            "phosphorus": (pd.to_numeric(dedup_df["P"], errors="coerce") / 2.24).round(2),
            "potassium": (pd.to_numeric(dedup_df["K"], errors="coerce") / 2.24).round(2),
            "ph": pd.to_numeric(dedup_df["ph"], errors="coerce").round(2),
            "organic_matter": (pd.to_numeric(dedup_df["oc"], errors="coerce") * 1.724).round(3),
            "fertility_code": pd.to_numeric(dedup_df["fertility"], errors="coerce").astype("Int64"),
        }
    )

    curated = curated.dropna().reset_index(drop=True)
    curated = curated[
        (curated["nitrogen"] >= 0)
        & (curated["nitrogen"] <= 2000)
        & (curated["phosphorus"] >= 0)
        & (curated["phosphorus"] <= 2000)
        & (curated["potassium"] >= 0)
        & (curated["potassium"] <= 2000)
        & (curated["ph"] >= 0)
        & (curated["ph"] <= 14)
        & (curated["organic_matter"] >= 0)
        & (curated["organic_matter"] <= 100)
        & (curated["fertility_code"].isin([0, 1, 2]))
    ].reset_index(drop=True)

    curated["fertility_grade"] = curated["fertility_code"].map(FERTILITY_LABEL_MAP)

    train_idx, test_idx = train_test_split(
        curated.index.to_numpy(),
        test_size=0.2,
        random_state=seed,
        stratify=curated["fertility_grade"],
    )
    split_col = pd.Series("train", index=curated.index)
    split_col.iloc[test_idx] = "test"
    curated["split"] = split_col

    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
    MANIFEST_PATH.parent.mkdir(parents=True, exist_ok=True)
    curated.to_csv(CURATED_CSV_PATH, index=False)

    csv_sha256 = hashlib.sha256(CURATED_CSV_PATH.read_bytes()).hexdigest()
    manifest = {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "dataset_source": "Indian Laboratory Soil Fertility Dataset (Mendeley / NouraAlgohary deduplicated lab records)",
        "source_url": RAW_DATA_URL,
        "raw_rows": raw_rows,
        "exact_duplicates_removed": duplicates_removed,
        "curated_rows": int(len(curated)),
        "unit_conversions": {
            "nitrogen_phosphorus_potassium": "kg/ha divided by 2.24 -> mg/kg (15 cm soil furrow slice)",
            "organic_matter": "Organic Carbon (OC%) multiplied by 1.724 -> Organic Matter (%)",
        },
        "class_counts": curated["fertility_grade"].value_counts().to_dict(),
        "split_counts": curated["split"].value_counts().to_dict(),
        "csv_path": CURATED_CSV_PATH.relative_to(PROJECT_ROOT).as_posix(),
        "csv_sha256": csv_sha256,
    }
    MANIFEST_PATH.write_text(json.dumps(manifest, indent=2), encoding="utf-8")
    return manifest


if __name__ == "__main__":
    summary = curate_soil_fertility_dataset()
    print(json.dumps(summary, indent=2))
