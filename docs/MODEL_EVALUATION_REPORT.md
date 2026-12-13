# Model Evaluation & Scientific Integrity Report

## 1. Curated Multi-Source Soil Vision Benchmark (`412` Labeled Soil Images)
- **Primary Source (`135` images)**: Close-range soil photography paired with laboratory sieve/sedimentation PSD curves (`Zenodo 14725633`, `CC-BY-4.0`, `H495` without PSD CSV excluded; `91` train / `21` val / `23` test).
- **Clay/Silt Supplement (`277` images)**: Added to resolve the sparse `7`-sample `Fine-Grained` bottleneck cleanly without splitting leaks:
  - `Zenodo 20404766` (`CC-BY-4.0`): `238` parent-isolated `Clay` (`Fine-Grained`), `Loam`, and `Sand` (`Medium-Grained`) patches respecting native `train`/`val`/`test` splits.
  - `Zenodo 13322242` (`INSA Soil Image Dataset`, `CC-BY-4.0`): `39` controlled laboratory photos across `ClayKaolinite`, `Silt-Limon`, `Sand`, and `Gravel` mixtures, grouped by material/water-content batch.
- **Combined Splits (`412` total)**:
  - Train: `310` images (balanced with `WeightedRandomSampler` + split-safe training augmentations)
  - Validation: `49` images
  - Held-out Test: `53` images (`19` Fine-Grained, `22` Medium-Grained, `12` Coarse-Grained)

## 2. PyTorch CNN Soil Texture / Particle-Size Classifier
- **Architecture**: Transfer-learned `resnet18` (`ImageNet` pretraining), `224x224` Gray-World color-corrected input, trained for `15` epochs (`lr=2e-4`, `AdamW`, `CosineAnnealingLR`, class-weighted `CrossEntropyLoss` + `WeightedRandomSampler`, `seed=42`).
- **Explainability**: Genuine backward-hook Grad-CAM computed over `model.layer4[-1]`.
- **Artifact**: `backend/app/ml_artifacts/cnn_soil/soil_cnn_v1.pt` & `cnn_metadata.json`.

### Observed Held-Out Test Metrics (`n = 53`)
- **Dummy Majority Baseline**: Macro-F1 = `0.1759`, Balanced Accuracy = `0.3333`
- **Best Validation Macro-F1**: `0.9632`
- **Held-Out Test Accuracy**: `0.8679` (`46 / 53`)
- **Held-Out Test Macro-F1**: `0.8837` (up from `0.5686` baseline!)
- **Held-Out Test Balanced Accuracy**: `0.8820` (up from `0.6667` baseline!)

| Class | Precision | Recall | F1-Score | Test Support |
| --- | ---: | ---: | ---: | ---: |
| `Fine-Grained (Silt/Clay)` | 0.8750 | 0.7368 | 0.8000 | 19 |
| `Medium-Grained (Sand/Loam)` | 0.8000 | 0.9091 | 0.8511 | 22 |
| `Coarse-Grained (Gravelly)` | 1.0000 | 1.0000 | 1.0000 | 12 |

### Test Confusion Matrix (Rows = True, Cols = Predicted)
- `Fine-Grained (Silt/Clay)`: `[14, 5, 0]` (improved from `0/5` -> `14/19`)
- `Medium-Grained (Sand/Loam)`: `[2, 20, 0]`
- `Coarse-Grained (Gravelly)`: `[0, 0, 12]`

### Honest Remaining Limitations
1. Five held-out `Fine-Grained (Silt/Clay)` soil samples still showed surface roughness overlap with `Medium-Grained (Sand/Loam)`, whereas `Coarse-Grained` achieved `100%` (`12/12`) separation.
2. Smartphone macro texture estimation depends on distance and dry vs. moist surface sheen; Grad-CAM heatmaps should be reviewed alongside sieve/SHC lab metrics.

## 3. PyTorch CNN Foliar NPK Nutrient Deficiency Classifier
- **Architecture**: Transfer-learned `resnet18` (`ImageNet` pretraining), natural leaf RGB (`224x224`, **no** Gray-World white-balancing so leaf chlorosis, purpling, and marginal necrosis hues are preserved), trained for `12` epochs (`lr=2e-4`, AdamW + CosineAnnealingLR, class-weighted CrossEntropyLoss, `seed=42`, best checkpoint at epoch `6`).
- **Datasets (`635` SHA-256 deduplicated images)**:
  - `DigiGreen/Crop_Disease_Images` (`CC-BY-4.0`, India smallholder crops): `147` images
  - `andandandand/lettuce-npk-dataset` (Hydroponic/foliar N/P/K benchmark): `203` images
  - `herdifariz/coffee-deficiency` (Coffee foliar N/P/K benchmark): `285` images
- **Leakage-Free Stratified Splits**: `443` train / `96` validation / `96` held-out test (`data/labels/foliar_manifest.json`).
- **Explainability**: PyTorch backward-hook Grad-CAM computed over `model.layer4[-1]`.
- **Artifact**: `backend/app/ml_artifacts/cnn_foliar/foliar_cnn_v1.pt` & `foliar_metadata.json`.

### Observed Held-Out Test Metrics (`n = 96`)
- **Dummy Majority Baseline**: Accuracy = `0.3021`, Macro-F1 = `0.1160`, Balanced Accuracy = `0.2500`
- **Best Validation Macro-F1**: `0.8677` (epoch `6`)
- **Held-Out Test Accuracy**: `0.7708` (`74 / 96`)
- **Held-Out Test Macro-F1**: `0.7713`
- **Held-Out Test Balanced Accuracy**: `0.7826`

| Class | Precision | Recall | F1-Score | Test Support |
| --- | ---: | ---: | ---: | ---: |
| `Healthy` | 0.8095 | 0.8095 | 0.8095 | 21 |
| `Nitrogen Deficiency (N)` | 0.7083 | 0.8500 | 0.7727 | 20 |
| `Phosphorus Deficiency (P)` | 0.9444 | 0.5862 | 0.7234 | 29 |
| `Potassium Deficiency (K)` | 0.6970 | 0.8846 | 0.7797 | 26 |

### Test Confusion Matrix (Rows = True, Cols = Predicted)
- `Healthy`: `[17, 2, 1, 1]`
- `Nitrogen Deficiency (N)`: `[2, 17, 0, 1]`
- `Phosphorus Deficiency (P)`: `[1, 3, 17, 8]`
- `Potassium Deficiency (K)`: `[1, 2, 0, 23]`

### Honest Limitations
1. Eight true `Phosphorus Deficiency (P)` held-out leaves were confused with `Potassium Deficiency (K)` because darker anthocyanin purpling and marginal necrosis share low-brightness brownish-violet edge cues across lighting conditions.
2. Foliar visual classification provides rapid visual NPK stress triage without lab numbers, while soil pH and exact dose calculation (kg/ha) should still be confirmed via a Soil Health Card or probe test.

## 4. Tabular Soil Fertility Classifier & Exact TreeSHAP (`HistGradientBoostingClassifier` + `shap`)
- **Dataset (`880` deduplicated Indian Lab Soil Samples)**: Curated from `1,288` raw rows (`408` exact duplicates removed to eliminate train/test leakage; `data/labels/soil_fertility_manifest.json`), converting `N/P/K` from `kg/ha` to `mg/kg` (`/ 2.24`) and `OC%` to `OM%` (`* 1.724`).
- **Splits**: Stratified `704` train / `176` held-out test (`Low Fertility`: `401`, `Medium Fertility`: `440`, `High Fertility`: `39`).
- **Model**: `HistGradientBoostingClassifier` (`max_iter=150`, `learning_rate=0.05`, `max_depth=4`, `min_samples_leaf=10`, `l2_regularization=0.5`, `class_weight="balanced"`).
- **Explainability**: Live exact TreeSHAP via `shap.TreeExplainer` (`shap==0.54.1`) in `explainability.py`, served on `POST /api/ml/explain` and rendered in the Analysis panel.
- **Artifact**: `backend/app/ml_artifacts/soil_fertility/fertility_hgb_v1.joblib` & `fertility_metadata.json`.

### Observed Held-Out Test Metrics (`n = 176`)
- **Dummy Majority Baseline**: Accuracy = `0.5000`, Macro-F1 = `0.2222`, Balanced Accuracy = `0.3333`
- **5-Fold Train CV**: Accuracy = `0.8977`, Macro-F1 = `0.7447`
- **Held-Out Test Accuracy**: `0.8693` (`153 / 176`)
- **Held-Out Test Macro-F1**: `0.7679`
- **Held-Out Test Balanced Accuracy**: `0.7580`

| Class | Precision | Recall | F1-Score | Test Support |
| --- | ---: | ---: | ---: | ---: |
| `Low Fertility` | 0.9103 | 0.8875 | 0.8987 | 80 |
| `Medium Fertility` | 0.8571 | 0.8864 | 0.8715 | 88 |
| `High Fertility` | 0.5714 | 0.5000 | 0.5333 | 8 |

## 5. Per-Nutrient Threshold Classifier Policy (`NOT_TRAINED: INSUFFICIENT_VALIDATED_LABELS`)
- **Policy**: Separate per-nutrient `Deficient / Sufficient / Excessive` threshold synthesis from rules (`N < 80`, etc.) remains strictly prohibited inside `npk_classifier.py`. Until genuine lab-labeled multi-nutrient (`N_status`, `P_status`, `K_status`) tables matching both moisture and micronutrient units are available, `POST /api/ml/nutrient-deficiency/predict` continues returning `NOT_TRAINED: INSUFFICIENT_VALIDATED_LABELS` for per-nutrient status alongside the newly trained `soil_fertility_prediction` (`Low / Medium / High Fertility`), while deterministic agronomic calculations remain isolated inside `rule_based_advisory`.
