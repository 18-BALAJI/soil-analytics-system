# Final System Architecture — SoilSense AI

## 1. Technology Stack
- **Frontend PWA:** Next.js `16.4.6`, React `19`, TypeScript, Tailwind CSS `v4`, same-origin Next API proxy (`/api/[...path]`), Web App Manifest (`frontend/src/app/manifest.ts`), Service Worker (`frontend/public/sw.js`).
- **Backend API:** FastAPI, Python `3.13.7`, SQLAlchemy, Pydantic, Alembic (`b4e8c2d91f30`).
- **Database:** PostgreSQL (`soil_ai_db` on `127.0.0.1:5432`).
- **Computer Vision & ML:** OpenCV (`opencv-python-headless==5.1.0.95`), PyTorch `2.15.0+cpu` (`resnet18`), scikit-learn (`1.9.1`, `HistGradientBoostingClassifier`, `LinearRegression`), `shap==0.54.1`.
- **Reporting & Voice:** ReportLab (`5.1.3`) A4 PDF generator; Sarvam AI TTS adapter (`sarvam.py`) with browser Web Speech fallback across 16 languages.
- **Storage & Deployment:** Local filesystem (`data/`) with optional AWS S3 / GCS cloud mirror, read-through retrieval, and delete hooks (`cloud.py`), Dockerfiles, `docker-compose.yml`, GitHub Actions CI.

## 2. Canonical Architecture Flow

```text
[Farmer / Agronomist PWA (Next.js 16, 16 Languages)]
   |-- HttpOnly Cookies (soil_access, soil_refresh) + X-CSRF-Token + Origin
   v
[Next.js Same-Origin Proxy (/api/[...path])]
   v
[FastAPI Application (backend/app/main.py)]
   |-- Auth & RBAC (ADMIN / AGRONOMIST / FARMER) -> /api/auth/*, /api/admin/*
   |-- Structured Field Parcels -> /api/fields/* (soil_fields)
   |-- Lab Records, CSV, PDF & Chronological Trends -> /api/soil-records/*
   |-- Image Ingestion, CV, Soil CNN & Grad-CAM -> /api/soil-images/*
   |-- Multimodal Assessments & Screening -> /api/assessments/*
   |-- ML Status, Fertility HGB, NPK Fallback & TreeSHAP -> /api/ml/*
   |-- Crop Suitability & 16-Lang Voice -> /api/advisory/*
   |-- Curated Dataset Inspection -> /api/datasets/*
   |
   +--> [PostgreSQL (alembic head: b4e8c2d91f30)]
   |      users, roles, user_roles, otp_verifications, refresh_tokens,
   |      login_audit_logs, soil_fields, soil_records, soil_images
   |
   +--> [Storage Layer (cloud.py + local.py)]
   |      data/uploads/original, data/processed/* + optional S3 / GCS sync/fetch/delete
   |
   +--> [ML Artifacts & Inference Services (backend/app/ml_artifacts/)]
          - cnn_soil/soil_cnn_v1.pt (ResNet-18 Soil PSD + Grad-CAM)
          - cnn_foliar/foliar_cnn_v1.pt (ResNet-18 Foliar NPK + Grad-CAM)
          - soil_fertility/fertility_hgb_v1.joblib (HistGradientBoosting + TreeSHAP)
          - npk_classifier (NOT_TRAINED ML state + explicit rule_based_npk_fallback)
```

## 3. Strict Separation of Methodologies
Every multimodal assessment response (`POST /api/assessments/full`, `GET /api/assessments/{id}`, `POST /api/ml/fusion/predict`) carries `fusion_method` and `method_attribution` distinguishing:
1. Deterministic weighted `SHI` and 10-crop / fertilizer heuristics (`rule_based_advisory`).
2. `NOT_TRAINED: INSUFFICIENT_VALIDATED_LABELS` multi-target ML status paired with `rule_based_fallback`.
3. `HistGradientBoostingClassifier` fertility grade + `shap.TreeExplainer` attributions (`ml_soil_fertility`).
4. Physical soil particle-size grading CNN (`cnn_soil_classification`, ISO 14688 texture, not chemical fertility).
5. Leaf symptom screening CNN (`foliar_npk_classification`, visual leaf chlorosis/purpling/scorch, not lab soil measurement).
