# Known Limitations & Scientific Boundaries — SoilSense AI

1. **Individual ML NPK Deficiency Classifiers (`NOT_TRAINED: INSUFFICIENT_VALIDATED_LABELS`)**:
   - `npk_classifier.py` keeps the 3-target (`nitrogen_status`, `phosphorus_status`, `potassium_status`) `GradientBoostingClassifier` bundle untrained because public open datasets audited (`SoilHealthDB_V1`, `Punjab`, `Mendeley`, `Zenodo`) do not jointly provide standardized units, volumetric/gravimetric moisture, and agronomist-verified nutrient deficiency labels.
   - Predictions return `available: false` alongside a transparently separated `rule_based_fallback` structure in `mg/kg`.

2. **Soil Fertility Classifier High-Fertility Class Sparsity**:
   - `HistGradientBoostingClassifier` (`fertility_hgb_v1.joblib`) was trained on `880` deduplicated Indian laboratory rows with only `39` `High Fertility` instances (`8` in the `176`-row held-out test set -> `precision = 0.5714`, `recall = 0.5000`, overall `accuracy = 0.8693`, `macro_f1 = 0.7679`). Predictions near the `Medium` / `High` boundary should be interpreted using the attached TreeSHAP explanations and laboratory test sheets.

3. **Foliar CNN Phosphorus vs Potassium Confusion**:
   - Held-out test evaluation (`n = 96`) achieved `0.7708` accuracy and `0.7713` macro-F1, with `Phosphorus Deficiency (P)` achieving `0.5862` recall (`17/29`, `8` leaves misclassified as `Potassium Deficiency (K)`). Visual leaf screening cannot replace soil chemical extraction (`mg/kg`) and pH measurement before chemical dosing.

4. **Soil Texture CNN Scope**:
   - Trained `resnet18` soil CNN classifies physical ISO 14688 particle-size grading (`Fine-Grained`, `Medium-Grained`, `Coarse-Grained`; `0.8837` macro-F1 on `53` held-out test images, `Fine-Grained` recall `14/19`). It measures physical aggregate texture—never N, P, K, or pH chemistry directly from soil photography.

5. **Trend Linear Extrapolation Boundaries**:
   - `trends.py` fits univariate ordinary least-squares (`LinearRegression`) against elapsed sampling days (`time_axis_mode: elapsed_sampling_days`). When samples share near-identical timestamps (`span < 0.01 days`), it explicitly falls back to ordinal indexing. Linear projections (`forecast_horizon_days: 30`) are heuristic summaries, not biophysical crop-simulation models.

6. **External Service & Environment Constraints**:
   - **Sarvam AI TTS (`SARVAM_API_KEY`)**: When unconfigured locally, `/api/advisory/speak` falls back cleanly to browser Web Speech API synthesis and explicitly labels the fallback (`Browser speech fallback — Sarvam AI cloud key unavailable`).
   - **SMTP / SMS OTP Delivery**: Live OTP delivery requires valid SMTP / `2Factor` credentials in `.env`; automated tests verify pipeline & security paths via deterministic mocks.
   - **Cloud Storage (S3/GCS)**: Retrieval/deletion/mirroring code is integrated (`cloud.py` + `soil_images.py`), but runtime S3/GCS bucket I/O depends on cloud credentials & SDK packages (`boto3` / `google-cloud-storage`) in production.
   - **Docker Engine & Physical Mobile PWA**: `docker` CLI was unavailable on the local Windows machine, and physical Android handset camera/PWA installability verification requires testing on an HTTPS domain or physical Android device.
