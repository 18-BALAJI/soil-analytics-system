# NPK Modeling System — Known Limitations & Safeguards

1. **Olsen Phosphorus Regression Withheld (`R² = 0.1917 < 0.25`):**
   - Multi-year cropland Olsen P depends strongly on unmeasured historical superphosphate/manure management rather than intrinsic soil physics and climate alone. Accordingly, `phosphorus_model.joblib` was **withheld** (`REJECTED_LOW_GENERALIZATION`), and SoilSense falls back safely to measured Soil Health Card lab rules and Foliar P CNN screening.

2. **Geographic & Pedological Domain Shift (Europe -> Tropical / Arid Soils):**
   - LUCAS (`Zenodo 22845926`) samples span pan-European temperate, Mediterranean, and boreal/alpine regions (`2009–2018`). Applying these regressors to weathered tropical Indian Oxisols, Vertisols, or flooded rice paddies incurs geographic extrapolation risk. Out-of-distribution quantile warnings (`[p01, p99]`) fire automatically whenever inputs or omitted texture/climate features exceed training bounds.

3. **Analytical Definition Gap: Total Soil Nitrogen (`g/kg`) vs. Mineralizable Available N (`mg/kg`):**
   - `nitrogen_model.joblib` predicts Total Kjeldahl Nitrogen (`g/kg`, ISO 11261), reflecting total organic + mineral N stocks (`r² = 0.9167` driven `94.0%` by organic matter), rather than immediate plant-available alkaline $\text{KMnO}_4$ Nitrogen (`mg/kg`). Fertilizer dosing should therefore never substitute predicted Total N (`g/kg`) 1:1 into available-N (`mg/kg`) Urea equations.

4. **Moderate Potassium Variance (`R² = 0.3377`, P90 Abs Error `189.9 mg/kg`):**
   - Extractable K reflects clay mineralogy and CEC alongside fertilization history. Predictions always include calibrated 80% quantile prediction intervals (`~78.0%` empirical test coverage) and trigger boundary ambiguity flags when intervals straddle `100` or `250 mg/kg`.

5. **Direct Multi-Target Classifier Remains Untrained (`NOT_TRAINED: INSUFFICIENT_VALIDATED_LABELS`):**
   - `npk_gb_models.joblib` remains disabled until agronomist-labeled lab NPK tables become available for `scripts/train_npk_model.py`.
