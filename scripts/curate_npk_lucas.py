"""Curate and preprocess the CC-BY-4.0 LUCAS Topsoil Survey dataset for Path B NPK regression.

Source:
- Zenodo 22845926 (Bystrova et al. 2026 / JRC ESDAC LUCAS 2009, 2015, 2018 Topsoil Surveys)
- License: CC-BY-4.0

Preprocessing & Scientific Integrity Rules:
1. Verifies file presence and MD5 checksum when full archive is present.
2. Normalizes units cleanly:
   - OC (g/kg) -> organic_carbon_pct = OC / 10.0, organic_matter_pct = organic_carbon_pct * 1.724
   - N (g/kg, ISO 11261 Total Kjeldahl Nitrogen) -> preserved honestly in g/kg (never relabeled as available N)
   - P (mg/kg, ISO 11263 Olsen P) -> kept in mg/kg
   - K (mg/kg, extractable K) -> kept in mg/kg
3. Deduplicates repeat (POINT_ID, Year) records and impossible physical measurements.
4. Splits strictly via `GroupShuffleSplit` on `POINT_ID` so multi-year samples from the same
   geographic point never leak across train and test sets.
"""

from __future__ import annotations

import hashlib
import json
import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd
from sklearn.model_selection import GroupShuffleSplit

PROJECT_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(PROJECT_ROOT))

RAW_CSV_PATH = PROJECT_ROOT / "data" / "external" / "lucas_soil" / "lucas_dataset.csv"
CURATED_CSV_PATH = PROJECT_ROOT / "data" / "external" / "lucas_soil" / "lucas_npk_curated.csv"
MANIFEST_PATH = PROJECT_ROOT / "data" / "labels" / "lucas_npk_manifest.json"
EXPECTED_MD5 = "9e9661be9a5a4100e0455ad104c855d3"

REGRESSION_FEATURES = [
    "ph",
    "organic_matter",
    "awc",
    "clay",
    "silt",
    "sand",
    "coarse",
    "bulk_density",
    "caco3",
    "elevation",
    "tmean_y",
    "ptot_y",
]

TARGETS_SPEC = {
    "nitrogen_g_kg": {"raw_col": "N", "min": 0.01, "max": 40.0, "unit": "g/kg", "method": "ISO 11261 Total Nitrogen"},
    "phosphorus_mg_kg": {"raw_col": "P", "min": 0.0, "max": 1000.0, "unit": "mg/kg", "method": "ISO 11263 Olsen P"},
    "potassium_mg_kg": {"raw_col": "K", "min": 0.0, "max": 5000.0, "unit": "mg/kg", "method": "Extractable K"},
}


def _file_hashes(path: Path) -> dict[str, str]:
    md5 = hashlib.md5()
    sha256 = hashlib.sha256()
    with path.open("rb") as fh:
        for chunk in iter(lambda: fh.read(1024 * 1024), b""):
            md5.update(chunk)
            sha256.update(chunk)
    return {"md5": md5.hexdigest(), "sha256": sha256.hexdigest()}


def assign_soil_texture_group(row: pd.Series) -> str:
    """Coarse USDA/ISO mineral texture grouping for stratified error analysis."""
    clay = row.get("clay")
    sand = row.get("sand")
    if pd.isna(clay) or pd.isna(sand):
        return "Unknown Texture"
    if clay >= 35.0:
        return "Fine (Clay-rich)"
    if sand >= 65.0 and clay < 20.0:
        return "Coarse (Sandy)"
    return "Medium (Loamy)"


def assign_climate_zone(row: pd.Series) -> str:
    """Macro-climatic zone from LUCAS annual temperature and precipitation for spatial bias analysis."""
    tmean = row.get("tmean_y")
    ptot = row.get("ptot_y")
    if pd.isna(tmean) or pd.isna(ptot):
        return "Unknown Climate"
    if tmean < 7.0:
        return "Boreal / Alpine"
    if tmean > 14.0 and ptot < 700.0:
        return "Mediterranean / Semi-arid"
    return "Temperate"


def curate_lucas_npk_dataset(
    raw_csv_path: Path = RAW_CSV_PATH,
    curated_csv_path: Path = CURATED_CSV_PATH,
    manifest_path: Path = MANIFEST_PATH,
    seed: int = 42,
    test_size: float = 0.2,
    verify_checksum: bool = True,
) -> dict[str, Any]:
    """Validate, convert units, deduplicate, and spatially split the LUCAS topsoil CSV."""
    if not raw_csv_path.is_file():
        raise FileNotFoundError(f"LUCAS raw CSV not found: {raw_csv_path}")

    hashes = _file_hashes(raw_csv_path)
    if verify_checksum and hashes["md5"] != EXPECTED_MD5:
        raise ValueError(f"LUCAS MD5 mismatch: got {hashes['md5']}, expected {EXPECTED_MD5}")

    raw_df = pd.read_csv(raw_csv_path, low_memory=False)
    raw_rows = int(len(raw_df))

    required_cols = {"POINT_ID", "Year", "pH_H2O", "OC", "awc", "clay", "silt", "sand", "coarse", "bulk_density", "CaCO3", "Elevation", "TMeanY", "PTotY", "Latitude", "Longitude", "N", "P", "K"}
    missing_cols = sorted(required_cols - set(raw_df.columns))
    if missing_cols:
        raise ValueError(f"LUCAS dataset missing expected columns: {missing_cols}")

    df = pd.DataFrame(
        {
            "point_id": pd.to_numeric(raw_df["POINT_ID"], errors="coerce"),
            "year": pd.to_numeric(raw_df["Year"], errors="coerce"),
            "latitude": pd.to_numeric(raw_df["Latitude"], errors="coerce"),
            "longitude": pd.to_numeric(raw_df["Longitude"], errors="coerce"),
            "elevation": pd.to_numeric(raw_df["Elevation"], errors="coerce"),
            "tmean_y": pd.to_numeric(raw_df["TMeanY"], errors="coerce"),
            "ptot_y": pd.to_numeric(raw_df["PTotY"], errors="coerce"),
            "ph": pd.to_numeric(raw_df["pH_H2O"], errors="coerce"),
            "oc_g_kg": pd.to_numeric(raw_df["OC"], errors="coerce"),
            "awc": pd.to_numeric(raw_df["awc"], errors="coerce"),
            "clay": pd.to_numeric(raw_df["clay"], errors="coerce"),
            "silt": pd.to_numeric(raw_df["silt"], errors="coerce"),
            "sand": pd.to_numeric(raw_df["sand"], errors="coerce"),
            "coarse": pd.to_numeric(raw_df["coarse"], errors="coerce"),
            "bulk_density": pd.to_numeric(raw_df["bulk_density"], errors="coerce"),
            "caco3": pd.to_numeric(raw_df["CaCO3"], errors="coerce"),
            "nitrogen_g_kg": pd.to_numeric(raw_df["N"], errors="coerce"),
            "phosphorus_mg_kg": pd.to_numeric(raw_df["P"], errors="coerce"),
            "potassium_mg_kg": pd.to_numeric(raw_df["K"], errors="coerce"),
        }
    )

    # Deduplicate (point_id, year) site-year pairs
    df = df.dropna(subset=["point_id", "year"]).copy()
    df["point_id"] = df["point_id"].astype("int64")
    df["year"] = df["year"].astype("int64")
    before_dedup = len(df)
    df = df.drop_duplicates(subset=["point_id", "year"]).reset_index(drop=True)
    duplicates_removed = before_dedup - len(df)

    # Unit standardization: Organic Carbon (g/kg) -> OC% (/10) -> Organic Matter % (* 1.724 Van Bemmelen)
    df["organic_carbon_pct"] = (df["oc_g_kg"] / 10.0).round(4)
    df["organic_matter"] = (df["organic_carbon_pct"] * 1.724).round(4)

    # Physical range validation & impossible value filtering
    invalid_mask = (
        df["ph"].isna()
        | (df["ph"] < 2.0)
        | (df["ph"] > 11.0)
        | df["organic_matter"].isna()
        | (df["organic_matter"] < 0.0)
        | (df["organic_matter"] > 100.0)
    )
    removed_invalid_core = int(invalid_mask.sum())
    df = df.loc[~invalid_mask].reset_index(drop=True)

    # Enforce physical bounds on optional soil covariates (coerce out-of-bounds to NaN rather than discarding valid targets)
    for col, lo, hi in [
        ("awc", 0.0, 1.0),
        ("clay", 0.0, 100.0),
        ("silt", 0.0, 100.0),
        ("sand", 0.0, 100.0),
        ("coarse", 0.0, 100.0),
        ("bulk_density", 0.05, 2.65),
        ("caco3", 0.0, 1000.0),
    ]:
        bad = (df[col] < lo) | (df[col] > hi)
        if bad.any():
            df.loc[bad, col] = np.nan

    # Enforce valid physical ranges on targets (preserve row if at least 1 valid N/P/K target exists)
    for tcol, spec in TARGETS_SPEC.items():
        bad_t = (df[tcol] < spec["min"]) | (df[tcol] > spec["max"])
        if bad_t.any():
            df.loc[bad_t, tcol] = np.nan

    target_cols = list(TARGETS_SPEC.keys())
    df = df.dropna(subset=target_cols, how="all").reset_index(drop=True)

    # Exclude organic histosols / peaty outliers > 30% OM from mineral arable benchmark OR keep flagged for OOD?
    # Keep them tagged cleanly (`is_organic_soil = organic_matter >= 20.0`) so training/evaluation reports both all mineral vs full.
    df["is_organic_soil"] = df["organic_matter"] >= 20.0
    df["texture_group"] = df.apply(assign_soil_texture_group, axis=1)
    df["climate_zone"] = df.apply(assign_climate_zone, axis=1)

    # Leakage-free spatial holdout split strictly grouped by `point_id`
    splitter = GroupShuffleSplit(n_splits=1, test_size=test_size, random_state=seed)
    train_idx, test_idx = next(splitter.split(df, groups=df["point_id"]))
    split_col = pd.Series("train", index=df.index)
    split_col.iloc[test_idx] = "test"
    df["split"] = split_col

    # Zero-overlap verification
    train_points = set(df.loc[df["split"] == "train", "point_id"].unique())
    test_points = set(df.loc[df["split"] == "test", "point_id"].unique())
    overlap = len(train_points.intersection(test_points))
    if overlap != 0:
        raise RuntimeError(f"Spatial leakage detected across point_id splits: {overlap}")

    curated_csv_path.parent.mkdir(parents=True, exist_ok=True)
    manifest_path.parent.mkdir(parents=True, exist_ok=True)
    df.to_csv(curated_csv_path, index=False)

    per_target_counts = {
        tcol: {
            "total": int(df[tcol].notna().sum()),
            "train": int(df.loc[df["split"] == "train", tcol].notna().sum()),
            "test": int(df.loc[df["split"] == "test", tcol].notna().sum()),
            "unit": spec["unit"],
            "method": spec["method"],
            "median": round(float(df[tcol].median()), 3),
            "p10": round(float(df[tcol].quantile(0.10)), 3),
            "p90": round(float(df[tcol].quantile(0.90)), 3),
        }
        for tcol, spec in TARGETS_SPEC.items()
    }

    manifest = {
        "status": "curated",
        "curated_at": datetime.now(timezone.utc).isoformat(),
        "source": "Processed LUCAS Topsoil Survey Dataset (Zenodo 22845926; European Commission JRC)",
        "doi": "10.5281/zenodo.22845926",
        "license": "CC-BY-4.0",
        "raw_csv_hashes": hashes,
        "raw_rows": raw_rows,
        "duplicates_removed": int(duplicates_removed),
        "removed_invalid_core": removed_invalid_core,
        "curated_rows": int(len(df)),
        "unique_spatial_points": int(df["point_id"].nunique()),
        "spatial_point_overlap_count": overlap,
        "years": {str(k): int(v) for k, v in df["year"].value_counts().sort_index().items()},
        "split_counts": {k: int(v) for k, v in df["split"].value_counts().items()},
        "feature_columns": REGRESSION_FEATURES,
        "targets": per_target_counts,
        "curated_csv_path": (
            str(curated_csv_path.resolve().relative_to(PROJECT_ROOT)).replace("\\", "/")
            if curated_csv_path.resolve().is_relative_to(PROJECT_ROOT)
            else str(curated_csv_path)
        ),
    }
    manifest_path.write_text(json.dumps(manifest, indent=2), encoding="utf-8")
    return manifest


if __name__ == "__main__":
    out = curate_lucas_npk_dataset()
    print(json.dumps(out, indent=2))
