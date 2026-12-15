# NPK Model Training Report — Path B & Path C Pipeline

**Training Script:** [`scripts/train_npk_regression.py`](../scripts/train_npk_regression.py)  
**Inference & Interpretation Module:** [`backend/app/services/ml/npk_regressor.py`](../backend/app/services/ml/npk_regressor.py) & [`npk_classifier.py`](../backend/app/services/ml/npk_classifier.py)  
**Artifacts Directory:** `backend/app/ml_artifacts/npk_classifier/`

---

## 1. Training Design & Candidate Comparison
- **Path A Direct Classification (`npk_gb_models.joblib`):** Preserved as `NOT_TRAINED: INSUFFICIENT_VALIDATED_LABELS` because no non-synthetic dataset supplies validated individual `Deficient/Sufficient/Excessive` lab targets alongside matching SoilSense features.
- **Path B Concentration Regression (`nitrogen`, `phosphorus`, `potassium`):**
  - Evaluated **4 estimators** per nutrient inside the `48,548`-row spatial training split using **5-fold `GroupKFold`** grouped strictly by `point_id` (`random_seed = 42`):
    1. `HistGradientBoosting_raw` (`max_iter=200`, `lr=0.06`, `max_depth=6`, `min_samples_leaf=25`, `l2_regularization=1.0`, native `NaN` handling)
    2. `HistGradientBoosting_log1p` (`TransformedTargetRegressor` with `log1p / expm1`)
    3. `RandomForest_log1p` (`SimpleImputer(median)` + `120` trees, `max_depth=14`, `min_samples_leaf=10`)
    4. `ExtraTrees_log1p` (`SimpleImputer(median)` + `120` trees, `max_depth=16`, `min_samples_leaf=10`)
  - **Calibration Gate (`min_test_r2_gate = 0.25`):** Targets failing `R² >= 0.25` on held-out spatial sites are automatically withheld without exporting `.joblib` checkpoints.
  - **Uncertainty Estimation:** Activated models bundle paired `q10` and `q90` `HistGradientBoostingRegressor(loss="quantile")` estimators (`max_iter=150`, `max_depth=5`, `min_samples_leaf=30`) producing 80% empirical prediction intervals.

---

## 2. Exported Artifacts (Strictly Validated Models Only)
- `nitrogen_model.joblib` (**Activated**: `HistGradientBoosting_raw` + `q10`/`q90`)
- `potassium_model.joblib` (**Activated**: `HistGradientBoosting_raw` + `q10`/`q90`)
- *`phosphorus_model.joblib` intentionally omitted / withheld (`test_r2 = 0.1917 < 0.25`)*
- `npk_model_metadata.json`, `feature_schema.json`, `training_metrics.json`, `threshold_reference.json`

---

## 3. Reproducibility Commands
```powershell
.\.venv\Scripts\python.exe scripts\curate_npk_lucas.py
.\.venv\Scripts\python.exe scripts\train_npk_regression.py --seed 42 --min-r2 0.25
```
