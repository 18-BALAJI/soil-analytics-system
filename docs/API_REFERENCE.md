# SoilSense AI — API Reference

Base URL (local development): `http://127.0.0.1:8010` (or via Next.js proxy `/api/*`).
Interactive Swagger UI is served at `/docs` and ReDoc at `/redoc`.

## System & Health
- `GET /` — Service welcome banner (`status: running`).
- `GET /health` & `GET /api/health` — Checks PostgreSQL connectivity, Alembic `migration_head`, writable `data/` storage, `storage_backend` readiness, and `cnn_classifier` readiness (`503` if degraded).

## Authentication & Administration
All cookie-authenticated `POST`, `PUT`, `PATCH`, `DELETE` requests require matching `Origin` and `X-CSRF-Token` headers.
- `POST /api/auth/register` — Register account (pending OTP activation).
- `POST /api/auth/login` — Authenticate credentials and issue login OTP challenge.
- `POST /api/auth/send-otp` — Resend/issue OTP for `register`, `login`, or `password_reset`.
- `POST /api/auth/verify-otp` — Verify OTP, activate account, and set HttpOnly `soil_access`, `soil_refresh`, and readable `soil_csrf` cookies.
- `POST /api/auth/forgot-password` / `POST /api/auth/reset-password` — OTP-verified password recovery.
- `POST /api/auth/refresh` — Rotate refresh & access tokens.
- `POST /api/auth/logout` — Revoke current session and clear cookies.
- `GET /api/auth/me` — Current authenticated user profile & roles.
- `GET /api/admin/users` — List all accounts (`ADMIN` only).
- `PUT /api/admin/users/{user_id}/role` — Assign `ADMIN`, `AGRONOMIST`, or `FARMER` role (`ADMIN` only).
- `PATCH /api/admin/users/{user_id}/active` — Activate/deactivate user (`ADMIN` only).

## Soil Records, Reports & Trends (`/api/soil-records`)
Requires authentication (`CurrentUser`); `FARMER` users access only their own records.
- `POST /api/soil-records/` — Create laboratory soil record with plausibility validation warnings.
- `GET /api/soil-records/` — Paginated soil record listing (`farm_field`, search filters).
- `GET /api/soil-records/summary` — Aggregate dashboard statistics and recent samples.
- `GET /api/soil-records/trends` — Multi-sample OLS `LinearRegression` slopes, next-sample projections, and `degradation_risk_index` (`0–100`). Optional `?farm_field=...`.
- `GET /api/soil-records/export/csv` — Download scoped records as CSV.
- `POST /api/soil-records/evaluate` — Evaluate unsaved N/P/K/pH/OM/Moisture measurements using rule-based SHI heuristics.
- `GET /api/soil-records/{record_id}` / `PATCH /api/soil-records/{record_id}` / `DELETE /api/soil-records/{record_id}` — Read, update, or delete record.
- `GET /api/soil-records/{record_id}/advisory` — Rule-based SHI + crop recommendations for saved record.
- `GET /api/soil-records/{record_id}/report.pdf` — Download generated A4 PDF Soil Health Report (`application/pdf`).

## Soil Images, CNN & Grad-CAM (`/api/soil-images`)
Requires authentication (`CurrentUser`).
- `POST /api/soil-images/upload` — Upload JPEG/PNG (`<= 10 MB`), resize (`224x224`), color-correct, GrabCut segment, and optionally mirror to S3/GCS.
- `GET /api/soil-images/` / `GET /api/soil-images/{image_id}` — List or retrieve soil image metadata.
- `GET /api/soil-images/{image_id}/file?variant=original|processed|corrected|segmented|mask` — Serve original or derived image files.
- `GET /api/soil-images/{image_id}/visual-analysis` — OpenCV RGB/HEX tone, darkness index, sharpness, and heuristic texture estimate.
- `GET /api/soil-images/{image_id}/explain-heatmap` — `224x224` PNG OpenCV local texture/humus saliency map (`X-Explainability-Method: opencv_texture_saliency`).
- `GET /api/soil-images/{image_id}/cnn-predict` — PyTorch CNN (`resnet18`) PSD grading classification (`Fine-Grained`, `Medium-Grained`, `Coarse-Grained`) & per-class probabilities.
- `GET /api/soil-images/{image_id}/gradcam` — `224x224` PNG PyTorch Grad-CAM overlay on final conv layer (`X-Explainability-Method: pytorch_grad_cam`; returns `503` if CNN checkpoint unavailable).
- `DELETE /api/soil-images/{image_id}` — Remove DB metadata and local disk image variants.

## Combined Multimodal Assessments & Machine Learning
- `POST /api/assessments/full` — Multipart create record + optional image upload, returning rule-based SHI, OpenCV visual analysis, ML NPK prediction, CNN PSD classification, and `cross_modal_notes`.
- `GET /api/assessments/{record_id}` — Retrieve combined diagnostic view for saved record and latest image.
- `GET /api/ml/status` — Status of tabular NPK classifier, PyTorch CNN soil classifier (including validation/test metrics), and storage backend adapter.
- `POST /api/ml/nutrient-deficiency/predict` — Structured NPK classification (`available: false`, `NOT_TRAINED: INSUFFICIENT_VALIDATED_LABELS` if untrained).
- `POST /api/ml/explain` — Structured feature attributions when NPK model is trained.
- `POST /api/ml/fusion/predict` — Authenticated multimodal fusion over structured metrics + optional `image_id`.

## Crop Advisory, Voice & Curated Datasets
- `GET /api/advisory/crops` / `GET /api/advisory/crops/{crop_id}` — Inspect 10 supported agronomic crop profiles.
- `POST /api/advisory/recommend` — Compute suitability scores and fertilizer plans.
- `POST /api/advisory/speak` — Build localized agronomic advisory script (`en`, `hi`, `kn`) with optional Sarvam AI TTS (`sarvam_ai`) or `browser_tts_fallback`.
- `GET /api/datasets/manifest`, `GET /api/datasets/statistics`, `GET /api/datasets/records`, `GET /api/datasets/samples/{sample_id}/psd`, `GET /api/datasets/images/{image_id}/file` — Curated Zenodo 14725633 dataset inspection endpoints.
