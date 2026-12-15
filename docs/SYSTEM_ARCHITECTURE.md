> **SUPERSEDED HISTORICAL DOCUMENT**: Retained for historical context. See [FINAL_SYSTEM_ARCHITECTURE.md](FINAL_SYSTEM_ARCHITECTURE.md) for the current canonical architecture (including `soil_fields`, Alembic `b4e8c2d91f30`, rule-based NPK fallback, chronological trends, and cloud storage retrieval/deletion).

# System Architecture Overview

## 1. Platform Summary
SoilSense AI (`Soil Analytics System`) is a full-stack multimodal agronomic platform combining structured laboratory soil nutrient analytics (`HistGradientBoostingClassifier` + `shap.TreeExplainer`), classical OpenCV visual analysis, dual PyTorch deep-learning vision models (Soil Texture/PSD CNN & Foliar NPK Deficiency CNN with Grad-CAM explainability), rule-based Soil Health Index (SHI), 10-crop suitability scoring with split application schedules, 16-language text & voice advisory, A4 PDF Soil Health Reports, and multi-sample linear degradation trend forecasting.

## 2. High-Level Component Architecture

```text
+-------------------------------------------------------------------+
| Frontend PWA (Next.js 16 + React 19 + TypeScript + Tailwind v4)   |
| - /dashboard, /analysis, /records, /images, /settings, /admin/*   |
| - Multilingual UI (16 languages + search picker) + SW + Manifest  |
| - Same-origin API proxy (/api/[...path]) forwarding cookies/CSRF  |
+---------------------------------+---------------------------------+
                                  | HTTP + HttpOnly Cookies + X-CSRF-Token
+---------------------------------v---------------------------------+
| Backend API Service (FastAPI + Python 3.13)                       |
| - Auth & RBAC (ADMIN / AGRONOMIST / FARMER) + OTP Email/SMS       |
| - Records & Multi-sample Trend Regression (/api/soil-records/*)   |
| - Image Pipeline & Storage Adapter (/api/soil-images/*)           |
| - Multimodal Diagnostic Fusion (/api/assessments/*, /api/ml/*)    |
| - Crop Advisory, PDF Report (ReportLab) & Sarvam/Browser Voice    |
+----------------+--------------------------------+-----------------+
                 |                                |
   +-------------v------------+     +-------------v-------------+
   | PostgreSQL (soil_ai_db)  |     | Artifact & Image Storage  |
   | - alembic head           |     | - data/uploads/original   |
   |   a91c7e2f4d10           |     | - data/processed/*        |
   | - Users, Roles, OTPs,    |     | - backend/app/ml_artifacts|
   |   RefreshTokens,         |     | - Local (default) or      |
   |   SoilRecords, SoilImages|     |   S3 / GCS mirror adapter |
   +--------------------------+     +---------------------------+
```

## 3. Data Flow Diagram (DFD Level 1)

```text
[Farmer / Agronomist (Mobile PWA)]
   | (1) Soil photo (Camera / File) + Lab NPK / pH / OM / Moisture
   v
[Next.js API Proxy /api/*] --(Cookie + CSRF Check)--> [FastAPI Ingestion Router]
   |
   +--> [P1: Validation & Preprocessing]
   |       - Image format/size check -> 224x224 Lanczos + Gray-World + GrabCut
   |       - Persist original & derived variants -> Local / S3 / GCS Storage
   |       - Store soil metrics & image metadata -> PostgreSQL (soil_records, soil_images)
   |
   +--> [P2: Multimodal Diagnostic Engine]
   |       - OpenCV color/humus darkness + Laplacian sharpness / Sobel texture
   |       - PyTorch ResNet-18 Soil CNN -> PSD grading + layer4[-1] Grad-CAM
   |       - PyTorch ResNet-18 Foliar CNN -> Leaf NPK deficiency + Grad-CAM
   |       - Tabular Soil Fertility HistGradientBoosting + shap.TreeExplainer
   |       - Multimodal consistency synthesis -> cross_modal_notes
   |
   +--> [P3: Advisory, Trends & Output Channels]
           - Rule-based SHI (0-100) + Crop Suitability Ranking + Split Schedule
           - OLS LinearRegression across historical samples -> Degradation Risk Index
           - A4 ReportLab PDF Export & 16-Language Sarvam AI / Browser Voice TTS
```

## 4. Core Services & Separation of Concerns

- **Rule-Based Soil Health & Crop Advisory (`backend/app/services/soil_advisory/`)**: Deterministic scoring of N, P, K, pH, Organic Matter, Moisture into `0–100` Soil Health Index (`overall_shi`) and compatibility scoring across 10 major crops (`advisory.py`). Multi-sample `LinearRegression` trend predictor & Degradation Risk Index (`trends.py`).
- **Classical Computer Vision (`backend/app/services/image_processing/`)**: Lanczos resize to `224x224`, Gray-World / CLAHE color correction, GrabCut soil foreground segmentation, dominant RGB/hex & darkness index, and Laplacian sharpness / Sobel texture metrics.
- **Deep Learning Vision & Grad-CAM (`backend/app/services/ml/cnn_soil_classifier.py`, `cnn_foliar_classifier.py`)**: Two PyTorch `resnet18` models with `layer4[-1]` Grad-CAM overlays: (1) Soil PSD classifier trained on `412` verified images (`Zenodo 14725633 + 13322242 INSA + 20404766`) achieving `0.8837` test macro-F1; and (2) Foliar NPK Deficiency classifier trained on `635` deduplicated leaf photos (`DigiGreen + Lettuce-NPK + Coffee-Deficiency`) achieving `0.7713` test macro-F1 without color-balance distortion.
- **Tabular Soil Fertility & SHAP (`backend/app/services/ml/soil_fertility_classifier.py`, `explainability.py`, `npk_classifier.py`)**: `HistGradientBoostingClassifier` trained on `880` deduplicated Indian laboratory soil fertility records (`0.8693` test accuracy / `0.7679` macro-F1) with live exact `shap.TreeExplainer` attributions (`shap==0.54.1`). Separate per-nutrient `Deficient/Sufficient/Excessive` threshold synthesis stays disabled (`NOT_TRAINED: INSUFFICIENT_VALIDATED_LABELS`).
- **Multimodal Diagnostic Fusion (`backend/app/services/ml/fusion.py`)**: Combines structured SHI rules, tabular NPK prediction (when trained), OpenCV visual analysis, and CNN PSD prediction with transparent cross-modal consistency notes.
- **Security & Auth (`backend/app/api/auth.py`, `backend/app/core/auth_dependencies.py`)**: Rotating cookie sessions (`soil_access`, `soil_refresh`), `X-CSRF-Token` + `Origin` verification on state-changing requests, IPv4-first SMTP OTP delivery with transient DNS retries, and per-user data ownership (`FARMER` vs `ADMIN`/`AGRONOMIST`).
