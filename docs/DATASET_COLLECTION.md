# Dataset Collection & Curation

## Status

Curated and validated close-range soil imagery is stored under `data/external/zenodo_14725633/` and indexed in [`data/labels/dataset_manifest.json`](../data/labels/dataset_manifest.json).

## Verified Curated Dataset

| Dataset | Source | DOI / URL | License | Images | Samples | Notes |
|---|---|---|---|---|---|---|
| Close range images of soils and their particle size distributions | Zenodo (`14725633`) | `10.5281/zenodo.14725633` | CC-BY-4.0 | 136 valid JPEGs (720×720 to 1600×1600) | 27 physical IDs (26 with PSD CSVs, 1 missing `H495.csv`) | Smartphone close-range soil images paired with laboratory sieve/sedimentation PSD curves. **Not NPK deficiency labels.** |

## Investigated & Rejected Sources

1. **SoilClass (`10.17632/6mx34nshm4.1`, Mendeley Data)**: Direct programmatic access returned `HTTP 403 Forbidden`.
2. **atousarad/soil-classification-dataset (`10.5281/zenodo.19410218`, Zenodo)**: Archive contained 400 Git LFS pointer text files (`~130` bytes each) rather than JPEG image payloads; caught and rejected by `curate_soil_dataset.py` integrity validation.
3. **SoilHealthDB_V1 (USDA-NRCS / Virginia Tech, GitHub)**: Contains 5,883 conservation literature rows, of which only 157 contain N+P+K+pH+OC simultaneously, with mixed units/methods (Kjeldahl N, nitrate ppm, kg/ha, t/ha), zero moisture records, and no agronomist-reviewed NPK deficiency class labels (`Deficient / Sufficient / Excessive`). Rejected as an NPK classification training source.

## Curation & Leakage Prevention

Run `python scripts/curate_soil_dataset.py` to:
- Validate image integrity with Pillow (`Image.verify()`).
- Compute per-image SHA-256 checksums and detect duplicates.
- Flag missing labels (`H495`).
- Assign deterministic sample-grouped `train` / `validation` / `test` splits (`70% / 15% / 15%`) so multiple photographs of the same physical soil sample never leak across splits.
