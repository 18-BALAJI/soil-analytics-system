# Dataset Provenance & Curation Audit — SoilSense AI

## 1. Soil Physical Particle-Size Distribution (PSD) Benchmark (`412` Images)
Used to train and evaluate the Soil Texture CNN (`backend/app/ml_artifacts/cnn_soil/soil_cnn_v1.pt`):
- **Primary Curated Dataset (`Zenodo 14725633`, `CC-BY-4.0`)**:
  - `136` total close-range soil photographs paired with laboratory sieve/sedimentation PSD curves (`data/labels/dataset_manifest.json`).
  - `1` record (`H495`) lacks a PSD curve and is excluded from supervised labels (`135` labeled images across `26` physical samples; sample-level grouped split: `91` train / `21` val / `23` test; zero sample leakage).
- **Clay/Silt Supplement (`277` images, `data/labels/soil_texture_manifest.json`)**:
  - `Zenodo 20404766` (`CC-BY-4.0`): `238` parent-isolated `Clay` (`Fine-Grained`), `Loam`, and `Sand` (`Medium-Grained`) patches preserving native `train`/`val`/`test` boundaries.
  - `Zenodo 13322242` (`INSA Soil Image Dataset`, `CC-BY-4.0`): `39` controlled laboratory photos (`ClayKaolinite`, `Silt-Limon`, `Sand`, `Gravel`) grouped by material/water batch.
- **Combined Benchmark Splits**: `310` train / `49` validation / `53` held-out test (`Fine-Grained`: 19, `Medium-Grained`: 22, `Coarse-Grained`: 12).

## 2. Foliar NPK Deficiency Benchmark (`635` Deduplicated Leaf Images)
Used to train and evaluate the Foliar NPK Deficiency CNN (`backend/app/ml_artifacts/cnn_foliar/foliar_cnn_v1.pt`, `data/labels/foliar_manifest.json`):
- **DigiGreen Crop Disease & Nutrient Images (`CC-BY-4.0`)**: `147` images.
- **Lettuce-NPK Dataset**: `203` hydroponic/foliar N/P/K images.
- **Coffee-Deficiency Dataset**: `285` foliar N/P/K deficiency images.
- **Deduplication & Splits**: SHA-256 hash deduplication performed prior to stratified splitting into `443` train / `96` validation / `96` held-out test across 4 classes (`Healthy`, `Nitrogen Deficiency (N)`, `Phosphorus Deficiency (P)`, `Potassium Deficiency (K)`).

## 3. Tabular Laboratory Soil Fertility Benchmark (`880` Deduplicated Records)
Used to train `HistGradientBoostingClassifier` (`backend/app/ml_artifacts/soil_fertility/fertility_hgb_v1.joblib`, `data/labels/soil_fertility_manifest.json`):
- Curated from `1,288` raw Indian laboratory rows after removing `408` exact duplicates to prevent train/test leakage (`SHA-256` tracked in `fertility_metadata.json`).
- Features standardized to SoilSense units: `N, P, K` converted from `kg/ha` to `mg/kg` (`/ 2.24`), `OC%` converted to `Organic Matter %` (`* 1.724`), plus `pH`.
- **Class Distribution (`704` train / `176` held-out test)**: `Low Fertility` (`401`), `Medium Fertility` (`440`), `High Fertility` (`39`, with only `8` in test split).

## 4. Audited External Datasets Excluded From `npk_classifier.py` Training
Audited datasets (`SoilHealthDB_V1`, `Punjab(1).tar.gz`, `AgriNet / Mendeley c7tr9j78td`, `Mendeley 6n3jjhncbp`, `Zenodo 15307297`) lacked unified laboratory moisture columns and agronomist-verified individual multi-target (`Deficient` / `Sufficient` / `Excessive`) N/P/K targets in matching units. Per scientific integrity rules, no synthetic targets were manufactured; `npk_classifier.py` preserves `NOT_TRAINED: INSUFFICIENT_VALIDATED_LABELS`.
