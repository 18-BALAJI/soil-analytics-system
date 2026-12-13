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
- `Dockerfile.backend`: `python:3.13-slim` + OpenCV system libraries + `requirements.txt` + `uvicorn backend.app.main:app --host 0.0.0.0 --port 8010`
- `Dockerfile.frontend`: Multi-stage `node:22-alpine` builder & runner serving production Next.js PWA on port `3000`
- `docker-compose.yml`: Orchestrates `postgres` (`postgres:16-alpine` with healthcheck), `backend` (mounting `./data:/app/data`), and `frontend` (`BACKEND_URL=http://backend:8010`)

Launch full stack:
```bash
POSTGRES_PASSWORD=your_secure_password docker compose up -d --build
docker compose exec backend alembic upgrade head
```

## 3. Continuous Integration (`.github/workflows/ci.yml`)
Automated GitHub Actions workflow runs on push/PR to `main`/`master`:
- **backend**: Provisions a `postgres:16-alpine` service, installs Python `3.13` dependencies (`requirements.txt` + CPU `torch`/`torchvision`), runs `alembic upgrade head`, and executes the full `pytest backend/tests tests/integration -v` suite (`51 passed`).
- **frontend**: Installs `frontend/package-lock.json` via `npm ci`, runs `npx tsc --noEmit`, `npm run lint`, and `npm run build`.

## 4. Load & Latency Benchmarking
Run `scripts/load_test.py` while the FastAPI backend is listening:
```powershell
.\.venv\Scripts\python.exe scripts/load_test.py --base-url http://127.0.0.1:8010 --requests 120 --concurrency 15
```
**Observed local benchmark (`120` concurrent requests, `15` concurrency across `/api/health`, `/api/ml/status`, `/api/advisory/crops`)**:
- **Throughput**: `52.14 req/s` (`2.302s` total elapsed, `0` HTTP/connection errors)
- **Latency (`ms`)**: `min 23.92` · `median 65.19` · `p95 1158.68` · `max 1359.65`
