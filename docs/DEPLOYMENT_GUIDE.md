# Deployment & Operations Guide

## 1. Local Development Setup

### Prerequisites
- Python `3.13` with `.venv`
- Node.js `22+` and `npm`
- PostgreSQL `16` (`soil_ai_db`)

### Environment Variables (`.env`)
Configure root `.env` with:
- `DATABASE_URL=postgresql://postgres:<password>@127.0.0.1:5432/soil_ai_db`
- `AUTH_SECRET_KEY=<strong-random-secret>`
- `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `EMAIL_FROM` (optional; required for live OTP emails)
- `SARVAM_API_KEY` (optional; enables Sarvam AI audio TTS, otherwise uses browser speech synthesis fallback)
- `STORAGE_BACKEND=local` (`local`, `s3`, or `gcs`) and `CLOUD_STORAGE_BUCKET` (when using S3/GCS)

### Database Migrations & Startup
```powershell
.\.venv\Scripts\alembic.exe upgrade head
.\.venv\Scripts\python.exe -m uvicorn backend.app.main:app --host 127.0.0.1 --port 8010
```
Frontend:
```powershell
cd frontend
npm ci
npm run build
npm run start
```

### Re-training the ML & PyTorch CNN Models
```powershell
.\.venv\Scripts\python.exe scripts/train_cnn_soil.py --backbone resnet18 --epochs 15 --batch-size 16 --lr 0.0002
.\.venv\Scripts\python.exe scripts/train_foliar_cnn.py --backbone resnet18 --epochs 12 --batch-size 16 --lr 0.0002
.\.venv\Scripts\python.exe scripts/train_fertility_model.py
```

## 2. Containerized Deployment (Docker Compose)
Files included in repository root:
- `Dockerfile.backend`: `python:3.13-slim` + OpenCV system libraries + `requirements.txt` + `HEALTHCHECK` against `/health` + `uvicorn backend.app.main:app --host 0.0.0.0 --port 8010`
- `Dockerfile.frontend`: Multi-stage `node:22-alpine` builder & runner serving production Next.js PWA on port `3000`
- `docker-compose.yml`: Orchestrates `postgres` (`postgres:16-alpine` with healthcheck), `backend` (mounting `./data:/app/data`), and `frontend` (`BACKEND_URL=http://backend:8010`)

> **Environment Note:** Docker CLI was not installed in the Windows verification host during local testing; `docker compose` build/runtime requires executing on a host with Docker Engine & Compose available.

Launch full stack:
```bash
POSTGRES_PASSWORD=your_secure_password docker compose up -d --build
docker compose exec backend alembic upgrade head
```

## 3. Continuous Integration (`.github/workflows/ci.yml`)
Automated GitHub Actions workflow runs on push/PR to `main`/`master`:
- **backend**: Provisions a `postgres:16-alpine` service, installs Python `3.13` dependencies (`requirements.txt` + CPU `torch`/`torchvision`), runs `alembic upgrade head` (current head `b4e8c2d91f30`), and executes the full `pytest backend/tests tests/integration -v` suite (`53 passed`).
- **frontend**: Installs `frontend/package-lock.json` via `npm ci`, runs `npx tsc --noEmit`, `npm run lint`, and `npm run build` (`16/16` routes).

## 4. Load & Latency Benchmarking
Run `scripts/load_test.py` while the FastAPI backend is listening:
```powershell
.\.venv\Scripts\python.exe scripts/load_test.py --base-url http://127.0.0.1:8019 --requests 60 --concurrency 10
```
**Observed local benchmark (`60` concurrent requests, `10` concurrency across `/api/health`, `/api/ml/status`, `/api/advisory/crops` on live PostgreSQL):**
- **Throughput**: `49.09 req/s` (`1.222s` total elapsed, `0` HTTP/connection errors)
- **Latency (`ms`)**: `min 9.92` · `median 42.16` · `p95 555.84` · `max 571.10`

**Observed single-request latencies (`httpx` against live Uvicorn + PostgreSQL):**
- `GET /api/health`: `212.27 ms` (`200`)
- `GET /api/ml/status`: `4.91 ms` (`200`)
- `POST /api/ml/fertility/predict`: `88.50 ms` (`200`)
- `POST /api/ml/explain`: `142.47 ms` (`200`)
- `POST /api/advisory/recommend`: `4.25 ms` (`200`)
