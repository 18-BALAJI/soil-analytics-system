# Test & Performance Execution Report — SoilSense AI

All automated tests below were executed directly after Stage 1–7 hardening against **live PostgreSQL (`127.0.0.1:5432`, Alembic revision `b4e8c2d91f30`)** and pinned project dependencies in `.venv` (no SQLite substitution).

---

## 1. Backend & Integration Suite (`pytest`)
- **Command:** `.\.venv\Scripts\python.exe -m pytest backend\tests tests\integration -v`
- **Result:** **`53 passed, 0 failed`** in **`28.16s`** (`1` `StarletteDeprecationWarning` regarding `httpx` in `starlette.testclient`).

| Test Module | Scope Covered | Passed |
|---|---|---:|
| `backend/tests/test_advisory.py` | Optimal SHI, acidic/deficient advice, excessive-nutrient fertilizer suppression, DAP N-credit, visual texture metrics | 4 |
| `backend/tests/test_auth_security.py` | Password/OTP hashing, 5-char minimum validation, SMTP config failure, registration->OTP->login->refresh rotation->logout, ownership guards, IPv4 SMTP retry, resend cooldown, lockout reset | 9 |
| `backend/tests/test_image_processing.py` | JPEG/PNG validation, `224x224` preprocessing, GrabCut segmentation, corrupt image rejection, split-safe augmentation | 5 |
| `backend/tests/test_ml_pipeline.py` | Untrained NPK status + `rule_based_npk_fallback` assertions, dataset gating, isolated fixture training pipeline, curated manifest leak-free check | 5 |
| `backend/tests/test_new_apis.py` | Curated dataset manifest/PSD/image serving, crop suitability catalog & recommend API, assessment payload validation, **`/api/fields` CRUD + record linking + cross-user isolation + `SET NULL` preservation** | 5 |
| `backend/tests/test_phase_ab_features.py` | A4 PDF report generation, `/api/health`, chronological `LinearRegression` trends (`elapsed_sampling_days`, `slope_per_30_days`, `r2`, `shi_trend`), Sarvam/fallback script API, SHAP explanation + CV heatmap | 4 |
| `backend/tests/test_phase_cd_features.py` | PSD CSV rules, Soil CNN + Grad-CAM, multimodal fusion (`foliar_image_path`, `method_attribution`), cloud storage fallback (`mirror`/`retrieve`/`delete`), Foliar CNN + Grad-CAM + API, TreeSHAP fertility, 16-language speak | 13 |
| `backend/tests/test_soil_record_schema.py` | Sample code trimming/uppercase normalization, plausibility range limits, warning triggers | 5 |
| `backend/tests/test_storage_paths.py` | Storage keys relative to `data/`, path traversal rejection | 2 |
| `tests/integration/test_end_to_end_api.py` | Full live E2E flow across Auth, PostgreSQL persistence, image upload, CV/CNN/Grad-CAM, SHP fertility, trends, PDF report | 1 |

---

## 2. Database Migration Verification
- **Command:** `.\.venv\Scripts\python.exe -m alembic upgrade head; alembic downgrade -1; alembic upgrade head; alembic current`
- **Result:** Passed cleanly (`a91c7e2f4d10 -> b4e8c2d91f30 -> a91c7e2f4d10 -> b4e8c2d91f30 (head)`), preserving existing records.

---

## 3. Frontend TypeScript, ESLint & Production Build
- **Command:** `Set-Location frontend; npx tsc --noEmit; npm run lint; npm run build`
- **Result:** Exit code **`0`**. Zero TypeScript errors, zero ESLint errors, **`16 / 16` routes** built with Next.js `16.4.6` (Turbopack).

---

## 4. Live Backend Concurrency & Endpoint Latency Benchmark
- **Target:** Temporary live Uvicorn server (`127.0.0.1:8019`) connected to live PostgreSQL `127.0.0.1:5432`.
- **Concurrent Load Test (`scripts/load_test.py --requests 60 --concurrency 10` across `/api/health`, `/api/ml/status`, `/api/advisory/crops`):**
  - Total elapsed: **`1.222s`** · Throughput: **`49.09 req/s`** · Errors: **`0`**
  - Latency (`ms`): `min = 9.92`, **`median = 42.16`**, **`p95 = 555.84`**, `max = 571.10`
- **Single-Endpoint HTTP Latency (`httpx`):**
  - `GET /api/health` -> `200` in **`212.27 ms`**
  - `GET /api/ml/status` -> `200` in **`4.91 ms`**
  - `POST /api/ml/fertility/predict` -> `200` in **`88.50 ms`**
  - `POST /api/ml/explain` (`shap.TreeExplainer`) -> `200` in **`142.47 ms`**
  - `POST /api/advisory/recommend` -> `200` in **`4.25 ms`**
