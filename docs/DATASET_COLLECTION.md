# Dataset Collection & Curation

## Status

Curated datasets are organized across four verified tracks:
- Close-range physical soil imagery (`Zenodo 14725633`) under `data/external/zenodo_14725633/`, indexed in [`data/labels/dataset_manifest.json`](../data/labels/dataset_manifest.json).
- Multi-source soil texture & clay/silt supplement (`Zenodo 20404766` + `Zenodo 13322242 INSA`) under `data/external/soil_texture_multi/`, indexed in [`data/labels/soil_texture_manifest.json`](../data/labels/soil_texture_manifest.json).
- Multi-source foliar NPK nutrient-deficiency imagery (`DigiGreen India` + `Lettuce-NPK` + `Coffee-Deficiency`) under `data/external/foliar_npk/`, indexed in [`data/labels/foliar_manifest.json`](../data/labels/foliar_manifest.json).
- Curated laboratory Soil Fertility records (`880` deduplicated Indian SHC lab samples) under `data/external/soil_fertility/`, indexed in [`data/labels/soil_fertility_manifest.json`](../data/labels/soil_fertility_manifest.json).

## Verified Curated Datasets

| Dataset | Source | DOI / URL | License | Size | Samples / Classes | Notes |
|---|---|---|---|---|---|---|
| Close range images of soils and their particle size distributions | Zenodo (`14725633`) | `10.5281/zenodo.14725633` | CC-BY-4.0 | 136 valid JPEGs (720×720 to 1600×1600) | 27 physical IDs (26 with PSD CSVs, 1 missing `H495.csv`) | Smartphone close-range soil images paired with laboratory sieve/sedimentation PSD curves. |
| Supplemental Soil Texture & Laboratory Soil Benchmark | Zenodo (`20404766` + `13322242 INSA`) | `10.5281/zenodo.20404766` & `10.5281/zenodo.13322242` | CC-BY-4.0 | 277 unique verified JPEGs | `Fine-Grained (Silt/Clay)`: 155, `Medium-Grained (Sand/Loam)`: 110, `Coarse-Grained (Gravelly)`: 12 | Combines parent-split Clay/Loam/Sand texture patches (`238`) with controlled Kaolinite clay, Silt, Sand, and Gravel mixtures (`39`) to boost `soil_cnn_v1.pt` Fine-Grained recall from `0/5` to `73.7%` (`14/19`). |
| Multi-source Foliar NPK Deficiency Benchmark | HuggingFace (`DigiGreen/Crop_Disease_Images`, `andandandand/lettuce-npk-dataset`, `herdifariz/coffee-deficiency`) | Open-license public datasets curated by `scripts/curate_foliar_dataset.py` | CC-BY-4.0 / public research | 635 unique verified JPEGs (SHA-256 deduplicated) | 4 balanced foliar classes (`Healthy`: 138, `Nitrogen Deficiency (N)`: 136, `Phosphorus Deficiency (P)`: 191, `Potassium Deficiency (K)`: 170) | Agronomist-reviewed & controlled foliar deficiency photos across smallholder crops, lettuce, and coffee (`foliar_cnn_v1.pt`). Preserves natural color (no Gray-World white balance). |
| Indian Laboratory Soil Fertility Dataset | Mendeley / Indian SHC Chemistry (`NouraAlgohary/Soil-Quality-Fertility-Prediction`, deduplicated) | Curated by `scripts/curate_soil_fertility.py` | Public Research | 880 unique rows (`408` exact duplicate rows removed from 1,288 raw rows) | `Medium Fertility`: 440, `Low Fertility`: 401, `High Fertility`: 39 | Lab-measured `N, P, K` converted `kg/ha -> mg/kg` (`/2.24`) and `OC% -> OM%` (`*1.724`); trains `HistGradientBoostingClassifier` + exact `shap.TreeExplainer`. |

## Investigated & Rejected Sources

1. **SoilClass (`10.17632/6mx34nshm4.1`, Mendeley Data)**: Direct programmatic access returned `HTTP 403 Forbidden`.
2. **atousarad/soil-classification-dataset (`10.5281/zenodo.19410218`, Zenodo)**: Archive contained 400 Git LFS pointer text files (`~130` bytes each) rather than JPEG image payloads; caught and rejected by `curate_soil_dataset.py` integrity validation.
3. **SoilHealthDB_V1 (USDA-NRCS / Virginia Tech, GitHub)**: Contains 5,883 conservation literature rows, of which only 157 contain N+P+K+pH+OC simultaneously, with mixed units/methods (Kjeldahl N, nitrate ppm, kg/ha, t/ha), zero moisture records, and no agronomist-reviewed NPK deficiency class labels (`Deficient / Sufficient / Excessive`). Rejected as an NPK classification training source.
4. **Punjab Government Soil Health Card XML Archive (`deepanshu-yadav/soil_data_analysis`, `Punjab(1).tar.gz`, GitHub)**: Contains 1,415 official Amritsar lab XML Soil Health Cards with numeric P, K, OC, pH and portal ratings for P and K (`Very Low` to `Very High`), but `Available Nitrogen (N)` is `--` (not tested) across all 1,415 cards, zero moisture values exist, and P/K ratings follow strict 1D portal bounds rather than multi-factor agronomist diagnosis. Rejected for 3-target NPK (`N, P, K`) training.
5. **AgriNet (`10.17632/c7tr9j78td.1`, Mendeley Data)**, **Soil Nutrient Dataset for Crop Advice (`10.17632/6n3jjhncbp.1`, Mendeley Data)**, and **Rice NPK Fertility (`10.5281/zenodo.15307297`, Zenodo)**: `AgriNet` (257 KVK Bareilly lab rows) and `Zenodo 15307297` (2,000 rows) contain numeric N/P/K measurements without per-nutrient `Deficient / Sufficient / Excessive` labels or moisture; `Mendeley 6n3jjhncbp` (1,653 SHC rows) contains categorical `L/M/H/VH` bins without continuous numeric concentrations. Under our strict no-label-synthesis policy (`Rule 5` / `npk_classifier.py`), continuous inputs are not artificially thresholded into synthetic training labels.

## Curation & Leakage Prevention

Run `python scripts/curate_soil_fertility.py` to remove duplicate records, normalize units, and generate deterministic `704 / 176` splits in `soil_fertility_manifest.json`.
Run `python scripts/curate_soil_texture_supplement.py` to curate parent-isolated clay/silt/sand/gravel imagery via HTTP byte ranges into `soil_texture_manifest.json`.
Run `python scripts/curate_foliar_dataset.py` to build the foliar NPK benchmark (`443` train / `96` validation / `96` test across 4 nutrient classes with SHA-256 deduplication and integrity checks).

Run `python scripts/curate_soil_dataset.py` to:
- Validate image integrity with Pillow (`Image.verify()`).
- Compute per-image SHA-256 checksums and detect duplicates.
- Flag missing labels (`H495`).
- Assign deterministic sample-grouped `train` / `validation` / `test` splits (`70% / 15% / 15%`) so multiple photographs of the same physical soil sample never leak across splits.
