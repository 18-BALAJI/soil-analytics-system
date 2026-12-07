# Model Evaluation & Scientific Integrity Report

## 1. Curated Soil Vision Dataset (Zenodo 14725633)
- **Source**: Close-range soil photography paired with laboratory sieve/sedimentation Particle-Size Distribution (PSD) curves (`DOI: 10.5281/zenodo.14725633`, License: `CC-BY-4.0`).
- **Physical Sample Breakdown**: `26` PSD-labeled soil samples yielding `135` labeled RGB images (`H495` without PSD CSV excluded).
  - `Fine-Grained (Silt/Clay)` (fines < 0.063 mm >= 50%): `7` physical samples
  - `Medium-Grained (Sand/Loam)` (fines < 50% and passing < 2.0 mm >= 50%): `8` physical samples
  - `Coarse-Grained (Gravelly)` (passing < 2.0 mm < 50%): `11` physical samples
- **Leakage Prevention**: Data splits in `data/labels/dataset_manifest.json` are strictly **sample-grouped** so photographs of the same physical soil sample never cross between train, validation, and test sets:
  - Train: `91` images (augmentation applied strictly to training partition)
  - Validation: `21` images
  - Held-out Test: `23` images

## 2. PyTorch CNN Soil Texture / Particle-Size Classifier
- **Architecture**: Transfer-learned `resnet18` (`torch==2.15.0+cpu`, `torchvision==0.29.2+cpu`) with `ImageNet` pretraining, `224x224` Gray-World color-corrected input, trained for `8` epochs (`lr=3e-4`, `batch_size=16`, `seed=42`).
- **Explainability**: Genuine backward-hook Grad-CAM computed over `model.layer4[-1]`.
- **Artifact**: `backend/app/ml_artifacts/cnn_soil/soil_cnn_v1.pt` & `cnn_metadata.json`.

### Observed Held-Out Test Metrics (`n = 23`)
- **Dummy Majority Baseline**: Macro-F1 = `0.2286`, Balanced Accuracy = `0.3333`
- **Best Validation Macro-F1**: `0.6296`
- **Held-Out Test Accuracy**: `0.7826` (`18 / 23`)
- **Held-Out Test Macro-F1**: `0.5686`
- **Held-Out Test Balanced Accuracy**: `0.6667`

| Class | Precision | Recall | F1-Score | Test Support |
| --- | ---: | ---: | ---: | ---: |
| `Fine-Grained (Silt/Clay)` | 0.0000 | 0.0000 | 0.0000 | 5 |
| `Medium-Grained (Sand/Loam)` | 0.5455 | 1.0000 | 0.7059 | 6 |
| `Coarse-Grained (Gravelly)` | 1.0000 | 1.0000 | 1.0000 | 12 |

### Test Confusion Matrix (Rows = True, Cols = Predicted)
- `Fine-Grained (Silt/Clay)`: `[0, 5, 0]`
- `Medium-Grained (Sand/Loam)`: `[0, 6, 0]`
- `Coarse-Grained (Gravelly)`: `[0, 0, 12]`

### Honest Limitations
1. With only 7 physical `Fine-Grained` samples in the entire dataset and subtle surface texture overlap between finely ground dry silt and medium sand in close-range RGB imagery, the unweighted `8`-epoch model confuses the `5` held-out `Fine-Grained` test images with `Medium-Grained` while separating `Coarse-Grained` (`F1 = 1.00`) cleanly.
2. Class-weighted sampling or additional paired lab soil photography datasets are recommended before deploying `Fine-Grained` visual discrimination in clinical field decisions.

## 3. Tabular NPK Deficiency Classifier (`NOT_TRAINED: INSUFFICIENT_VALIDATED_LABELS`)
- **Policy**: The system refuses to synthesize fake NPK deficiency labels from rule-based thresholds (`N < 80`, etc.). Until real paired farmer/agronomic lab N/P/K deficiency labels are provided, `GET /api/ml/status` and `POST /api/ml/nutrient-deficiency/predict` report `available: false` (`NOT_TRAINED: INSUFFICIENT_VALIDATED_LABELS`), while deterministic agronomic advice remains isolated inside `rule_based_advisory`.
