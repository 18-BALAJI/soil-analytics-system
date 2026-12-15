# NPK ML & Diagnostic API Integration Specification

This document describes how individual N, P, K ML predictions, threshold interpretations, uncertainty intervals, and rule-based fallbacks integrate across SoilSense AI backend endpoints and the Next.js frontend.

---

## 1. Backend Endpoints

### A. `GET /api/ml/status`
Reports complete status separating Path A direct classifiers from Path B regression models:
- Top-level Path A fields:
  - `available` (`false` when `npk_gb_models.joblib` absent)
  - `status`: `"NOT_TRAINED: INSUFFICIENT_VALIDATED_LABELS"`
  - `targets`: `["nitrogen_status", "phosphorus_status", "potassium_status"]`
- Path B / C fields:
  - `npk_regression`: `{ available, status ("TRAINED_REGRESSION"), model_version, algorithm, dataset_source, active_nutrients, targets, evaluation_metrics, rejected_targets }`
  - `threshold_reference`: Method-specific agronomic cutoffs for `nitrogen` (`g/kg`), `phosphorus` (`mg/kg`), `potassium` (`mg/kg`).

### B. `POST /api/ml/npk/predict-concentration`
Leakage-free Path B + Path C endpoint requiring **only non-NPK soil/environmental covariates**:
- **Request JSON (`NpkRegressionRequest`):**
  - Required: `ph` (`0–14`), `organic_matter` (`0–100%`)
  - Optional: `moisture` (`0–100%`), `awc` (`0–1`), `clay`, `silt`, `sand`, `coarse` (`0–100%`), `bulk_density` (`0.05–2.65`), `caco3` (`0–1000`), `elevation`, `tmean_y`, `ptot_y`
- **Response:**
  - `available`, `status`, `diagnostic_method: "ml_regression_plus_agronomic_threshold"`
  - `ood_detected` (`bool`), `ood_warnings` (`list[str]`), `missing_optional_features` (`list[str]`)
  - `nutrients`: Per-nutrient dict for `nitrogen`, `phosphorus`, `potassium`. Active validated targets return `predicted_concentration`, `unit`, `prediction_interval_80pct: { lower, upper }`, `threshold_interpretation`, `uncertainty_level`, `lab_method`, `explanation`, and `limitations`. Rejected/low-$R^2$ targets return `available: false`, `status: "REJECTED_LOW_GENERALIZATION"`, and `reason`.

### C. `POST /api/ml/nutrient-deficiency/predict`
Preserves backward compatibility while integrating Path B/C cleanly:
- Direct classifier (`available: false`, `status: NOT_TRAINED: INSUFFICIENT_VALIDATED_LABELS`, `predictions: null`) remains strictly separated from:
  - `diagnostic_method`: `"ml_regression_plus_agronomic_threshold"` (when regression active) or `"rule_based_fallback"`
  - `regression_available`: `bool`
  - `npk_regression`: Full Path B/C concentration + threshold assessment output
  - `rule_based_fallback`: Measured-NPK agronomic heuristic (`mg/kg`, `is_ml_prediction: false`)
  - `soil_fertility_prediction`: `HistGradientBoostingClassifier` fertility grade (`Low / Medium / High Fertility`)

### D. Combined Assessments (`POST /api/assessments/full`, `GET /api/assessments/{id}`, `POST /api/ml/fusion/predict`)
- `fusion.py` exposes `"npk_regression": ml_npk.get("npk_regression")` alongside `rule_based_advisory`, `ml_npk_prediction`, `ml_soil_fertility`, `cnn_soil_classification`, `foliar_npk_classification`, and explicit `method_attribution`.

---

## 2. Frontend Rendering ([`analysis/page.tsx`](../frontend/src/app/analysis/page.tsx) & [`settings/page.tsx`](../frontend/src/app/settings/page.tsx))
- Displays distinct visual badges for `Deficient` (rose), `Sufficient` (emerald), `Excessive` (amber), and `Withheld (Low R^2)` (slate).
- Never fabricates percentage classification confidence on thresholded regression outputs; displays calibrated **80% prediction intervals (`lower–upper unit`)**, analytical method (`ISO 11261` / `ISO 11263`), and any **Out-of-Distribution warnings**.
