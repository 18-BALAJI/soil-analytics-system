# SoilSense AI — API Reference

Base URL (local development): `http://127.0.0.1:8010` (or via Next.js proxy `/api/*`).
Interactive Swagger UI is served at `/docs` and ReDoc at `/redoc`.

## System & Health
- `GET /` — Service welcome banner (`status: running`).
- `GET /health` & `GET /api/health` — Checks PostgreSQL connectivity, Alembic `migration_head`, writable `data/` storage, `storage_backend` readiness, and readiness of `cnn_classifier`, `foliar_npk_classifier`, and `soil_fertility_classifier` (`503` if degraded).

## Authentication & Administration
All cookie-authenticated `POST`, `PUT`, `PATCH`, `DELETE` requests require matching `Origin` and `X-CSRF-Token` headers.
- `POST /api/auth/register` — Register account (pending OTP activation).
- `POST /api/auth/login` — Authenticate password for verified accounts and issue HttpOnly cookies directly (pending accounts receive an OTP reminder challenge without rotating session cookies).
- `POST /api/auth/send-otp` — Resend/issue OTP for `register`, `login`, or `password_reset`.
- `POST /api/auth/verify-otp` — Verify OTP, activate account, and set HttpOnly `soil_access`, `soil_refresh`, and readable `soil_csrf` cookies.
- `POST /api/auth/forgot-password` / `POST /api/auth/reset-password` — OTP-verified password recovery.
- `POST /api/auth/refresh` — Rotate refresh & access tokens.
- `POST /api/auth/logout` — Revoke current session and clear cookies.
- `GET /api/auth/me` — Current authenticated user profile & roles.
- `GET /api/admin/users` — List all accounts (`ADMIN` only).
- `PUT /api/admin/users/{user_id}/role` — Assign `ADMIN`, `AGRONOMIST`, or `FARMER` role (`ADMIN` only).
- `PATCH /api/admin/users/{user_id}/active` — Activate/deactivate user (`ADMIN` only).

## Farms & Structured Fields (`/api/fields`)
Requires authentication (`CurrentUser`); `FARMER` accounts access only their own fields.
- `POST /api/fields/` — Create structured field parcel (`field_code`, `farm_name`, `field_name`, `location`, `area_value`, `area_unit`, `current_crop`, `last_sampled_at`).
- `GET /api/fields/` — List accessible fields with linked `record_count`.
- `GET /api/fields/{field_id}` / `PATCH /api/fields/{field_id}` / `DELETE /api/fields/{field_id}` — Retrieve, update, or delete parcel (deleting detaches linked `soil_records.field_id` via `ON DELETE SET NULL`, preserving historical tests).

## Soil Records, Reports & Trends (`/api/soil-records`)
Requires authentication (`CurrentUser`); `FARMER` users access only their own records. Accepts optional `field_id` (foreign key to `soil_fields`) alongside `farm_field`.
- `POST /api/soil-records/` — Create laboratory soil record with plausibility validation warnings.
- `GET /api/soil-records/` — Paginated soil record listing (`farm_field`, search filters).
- `GET /api/soil-records/summary` — Aggregate dashboard statistics and recent samples.
- `GET /api/soil-records/trends` — Chronological multi-sample OLS `LinearRegression` over elapsed sampling days (`time_axis_mode: elapsed_sampling_days`), per-30-day slopes, `r2`, historical `shi_trend`, `degradation_risk_index`, and horizon limitations. Optional `?farm_field=...`.
- `GET /api/soil-records/export/csv` — Download scoped records as CSV.
- `POST /api/soil-records/evaluate` — Evaluate unsaved N/P/K/pH/OM/Moisture measurements using rule-based SHI heuristics.
- `GET /api/soil-records/{record_id}` / `PATCH /api/soil-records/{record_id}` / `DELETE /api/soil-records/{record_id}` — Read, update, or delete record.
- `GET /api/soil-records/{record_id}/advisory` — Rule-based SHI + crop recommendations for saved record.
- `GET /api/soil-records/{record_id}/report.pdf` — Download generated A4 PDF Soil Health Report (`application/pdf`).

## Soil Images, CNN & Grad-CAM (`/api/soil-images`)
Requires authentication (`CurrentUser`).
- `POST /api/soil-images/upload` — Upload JPEG/PNG (`<= 10 MB`), resize (`224x224`), color-correct, GrabCut segment, and optionally mirror to S3/GCS.
- `GET /api/soil-images/` / `GET /api/soil-images/{image_id}` — List or retrieve soil image metadata.
- `GET /api/soil-images/{image_id}/file?variant=original|processed|corrected|segmented|mask` — Serve original or derived image files from local disk or S3/GCS cloud retrieval cache fallback.
- `GET /api/soil-images/{image_id}/visual-analysis` — OpenCV RGB/HEX tone, darkness index, sharpness, and heuristic texture estimate.
- `GET /api/soil-images/{image_id}/explain-heatmap` — `224x224` PNG OpenCV local texture/humus saliency map (`X-Explainability-Method: opencv_texture_saliency`).
- `GET /api/soil-images/{image_id}/cnn-predict` — PyTorch CNN (`resnet18`) PSD grading classification (`Fine-Grained`, `Medium-Grained`, `Coarse-Grained`) & per-class probabilities.
- `GET /api/soil-images/{image_id}/gradcam` — `224x224` PNG PyTorch Grad-CAM overlay on final conv layer (`X-Explainability-Method: pytorch_grad_cam`; returns `503` if CNN checkpoint unavailable).
- `DELETE /api/soil-images/{image_id}` — Remove DB metadata, S3/GCS cloud objects (when configured), and local disk image variants.

## Combined Multimodal Assessments & Machine Learning
- `POST /api/assessments/full` — Multipart create record (accepts optional `field_id`, `farm_field`, and image `file`), returning rule-based SHI, OpenCV visual analysis, Soil Fertility ML prediction, tabular NPK status + `rule_based_fallback`, CNN PSD classification, optional foliar screening, `method_attribution`, and `cross_modal_notes`.
- `POST /api/assessments/image-screen` — Camera-only or upload screening supporting `target=soil` (ResNet-18 PSD grading + GrabCut + Grad-CAM) or `target=foliar` (ResNet-18 Foliar NPK deficiency + natural leaf color + Grad-CAM + symptom guidance) without requiring lab metrics.
- `GET /api/assessments/{record_id}` — Retrieve combined diagnostic view for saved record and latest image (`ml_soil_fertility`, `cnn_soil_classification`, `method_attribution`, `cross_modal_notes`).
- `GET /api/ml/status` — Status of `soil_fertility_classifier` (`HistGradientBoostingClassifier`), per-nutrient `npk_classifier`, PyTorch `cnn_soil_classifier`, PyTorch `foliar_npk_classifier`, and `storage` adapter.
- `POST /api/ml/fertility/predict` — Structured laboratory Soil Fertility classification (`Low Fertility` / `Medium Fertility` / `High Fertility`) with calibrated class probabilities.
- `POST /api/ml/nutrient-deficiency/predict` — Structured NPK classification (`available: false`, `NOT_TRAINED: INSUFFICIENT_VALIDATED_LABELS` for ML fields, paired with an explicitly separated `rule_based_fallback` heuristic structure in `mg/kg`, plus `soil_fertility_prediction`).
- `POST /api/ml/explain` — Real Shapley feature attributions computed via `shap.TreeExplainer` (`method: shap_tree_explainer`) on the trained Soil Fertility model (and NPK models if trained).
- `POST /api/ml/fusion/predict` — Authenticated multimodal fusion over structured metrics + optional `image_id`.

## Crop Advisory, Voice & Curated Datasets
- `GET /api/advisory/crops` / `GET /api/advisory/crops/{crop_id}` — Inspect 10 supported agronomic crop profiles (with optional `?season=` or `?category=` filtering).
- `POST /api/advisory/recommend` — Compute suitability scores, Urea/DAP/MOP deficits (`kg/ha`), and structured 3-stage `application_schedule`.
- `POST /api/advisory/speak` — Build localized agronomic advisory script across 16 languages (`en`, `hi`, `kn`, `te`, `ta`, `ml`, `mr`, `gu`, `bn`, `pa`, `or`, `as`, `ur`, `es`, `fr`, `ar`) with optional Sarvam AI TTS (`sarvam_ai`) or `browser_tts_fallback`.
- `GET /api/datasets/manifest`, `GET /api/datasets/statistics`, `GET /api/datasets/records`, `GET /api/datasets/samples/{sample_id}/psd`, `GET /api/datasets/images/{image_id}/file` — Curated Zenodo 14725633 PSD dataset inspection endpoints.
