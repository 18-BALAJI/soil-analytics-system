# NPK Model Evaluation & Generalization Report

All metrics below are directly measured from [`training_metrics.json`](../backend/app/ml_artifacts/npk_classifier/training_metrics.json) on spatially isolated LUCAS held-out `point_id` sites (`n_test = 12,003–12,078`).

---

## 1. Cross-Validation Model Comparison (5-Fold `GroupKFold` on Train Set)

| Nutrient (Unit) | Dummy Median (Test `R²` / `MAE`) | `HistGradientBoosting_raw` CV `R²` | `HistGradientBoosting_log1p` CV `R²` | `RandomForest_log1p` CV `R²` | `ExtraTrees_log1p` CV `R²` |
|---|---|---|---|---|---|
| **Nitrogen (`g/kg`)** | `-0.1054` / `1.8383` | **`0.9195 ± 0.0062`** | `0.9192 ± 0.0058` | `0.9161 ± 0.0053` | `0.9121 ± 0.0055` |
| **Potassium (`mg/kg`)** | `-0.0733` / `121.639` | **`0.3576 ± 0.0228`** | `0.3187 ± 0.0248` | `0.3161 ± 0.0228` | `0.2910 ± 0.0217` |
| **Olsen Phosphorus (`mg/kg`)** | `-0.0670` / `20.321` | **`0.2258 ± 0.0117`** *(failed gate)* | `0.1032 ± 0.0073` | `0.1239 ± 0.0095` | `0.0820 ± 0.0101` |

---

## 2. Final Held-Out Spatial Test Metrics & Production Decision

| Nutrient | Test `n` | Selected Algorithm | Held-Out `MAE` | Held-Out `RMSE` | Held-Out `R²` | 80% PI Coverage | Production Status |
|---|---|---|---|---|---|---|---|
| **Nitrogen (`g/kg`)** | `12,076` | `HistGradientBoosting_raw` | **`0.4914`** | **`1.0699`** | **`0.9167`** | `78.58%` (`0.7858`) | **Activated (`nitrogen_model.joblib`)** |
| **Potassium (`mg/kg`)** | `12,078` | `HistGradientBoosting_raw` | **`89.3402`** | **`171.3330`** | **`0.3377`** | `78.04%` (`0.7804`) | **Activated (`potassium_model.joblib`)** |
| **Olsen Phosphorus (`mg/kg`)** | `12,003` | `HistGradientBoosting_raw` | `17.9511` | `29.4626` | `0.1917` | — | **Withheld (`REJECTED_LOW_GENERALIZATION`, `< 0.25`)** |

---

## 3. Residual & Subgroup Generalization Breakdown

### Nitrogen (`g/kg`, Mean Bias `+0.0031`, Median Abs Residual `0.2174`, P90 Abs Residual `1.0687`)
- **Texture Groups:** Coarse/Sandy (`n=2,283`, `R²=0.9166`, `MAE=0.3823`), Fine/Clay (`n=1,326`, `R²=0.9119`, `MAE=0.3667`), Medium/Loam (`n=8,467`, `R²=0.9153`, `MAE=0.5404`).
- **Climate Zones:** Temperate (`n=8,374`, `R²=0.9193`, `MAE=0.4038`), Boreal/Alpine (`n=2,289`, `R²=0.9017`, `MAE=0.9574`), Mediterranean/Semi-arid (`n=1,413`, `R²=0.7663`, `MAE=0.2555`).
- **Top Feature Importances:** `organic_matter` (`0.9399`), `ph` (`0.0273`), `ptot_y` (`0.0144`), `tmean_y` (`0.0054`).

### Potassium (`mg/kg`, Mean Bias `+1.5706`, Median Abs Residual `54.8346`, P90 Abs Residual `189.9197`)
- **Texture Groups:** Coarse/Sandy (`n=2,284`, `R²=0.2704`, `MAE=47.4316`), Fine/Clay (`n=1,326`, `R²=0.3022`, `MAE=136.9094`), Medium/Loam (`n=8,468`, `R²=0.2575`, `MAE=93.1951`).
- **Climate Zones:** Temperate (`n=8,375`, `R²=0.2523`, `MAE=90.8299`), Boreal/Alpine (`n=2,290`, `R²=0.3915`, `MAE=58.8589`), Mediterranean/Semi-arid (`n=1,413`, `R²=0.4215`, `MAE=129.9109`).
- **Top Feature Importances:** `organic_matter` (`0.2338`), `clay` (`0.2072`), `ph` (`0.1674`), `tmean_y` (`0.1456`), `ptot_y` (`0.1208`).
