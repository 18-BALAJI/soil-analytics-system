# SoilSense AI — Production & Local Deployment Guide

## 1. Required Software & Pinned Versions
- **Python**: `3.13`
- **Node.js / npm**: Node.js `22.x` (`npm` for Next.js `16.4.6` / React `19.3.0`)
- **Database**: PostgreSQL `16+` (`soil_ai_db`)
- **Python Packages**: Pinned in `requirements.txt` (`FastAPI 0.165.0`, `SQLAlchemy 2.1.9`, `Alembic 1.20.1`, `scikit-learn 1.9.1`, `shap 0.54.1`, `opencv-python-headless 5.1.0.95`, `reportlab 5.1.3`)
- **PyTorch CPU Runtime**: Required separately for ResNet-18 Soil Texture & Foliar CNN inference:
  `pip install torch torchvision --index-url https://download.pytorch.org/whl/cpu`

---

## 2. Environment Variable Configuration
Copy `.env.example` to `.env` and fill values before startup. Never commit `.env` or `frontend/.env.local`.

| Variable | Development | Production Requirement |
|---|---|---|
| `APP_ENV` | `development` | `production` (enables `Secure` cookies, hides `/docs` when `DEBUG=false`, stops localhost CORS defaults) |
| `DEBUG` | `true` | `false` (mandatory when `APP_ENV=production`) |
| `DATABASE_URL` | `postgresql://postgres:<pw>@localhost:5432/soil_ai_db` | PostgreSQL connection string (`@postgres:5432/...` in Docker) |
| `SECRET_KEY` | Dev placeholder | Unique random string (`>= 32` characters) |
| `OTP_HASH_SECRET` | Dev placeholder | Separate unique random string (`>= 32` characters) |
| `EMAIL_OTP_PROVIDER` | `smtp` | `smtp` |
| `OTP_DELIVERY_PROVIDER` | `console` (local only) or blank for SMTP | Blank / unset (`console` is rejected in production) |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USERNAME`, `SMTP_PASSWORD`, `EMAIL_FROM` | Optional if `OTP_DELIVERY_PROVIDER=console` | Mandatory live SMTP credentials for Email OTP |
| `CORS_ORIGINS` | `http://localhost:3000` | Comma-separated HTTPS frontend origin(s), e.g. `https://soilsense.example.com` |
| `FRONTEND_URL` / `BACKEND_URL` | `http://localhost:3000` / `http://127.0.0.1:8010` | `https://...` domain / `http://backend:8010` inside Docker |
| `STORAGE_BACKEND` | `local` | `local` (with persistent volume) or `s3` / `gcs` (`CLOUD_STORAGE_BUCKET` required) |
| `SARVAM_API_KEY` | Optional | Optional (`browser_tts_fallback` activates when unset) |

For the Next.js server proxy (`frontend/src/app/api/[...path]/route.ts`), runtime `BACKEND_URL` takes precedence over `NEXT_PUBLIC_API_URL`.

---

## 3. Windows Local Development Setup

### A. Backend & Database (PowerShell)
1. Ensure PostgreSQL `16` is running on `localhost:5432` and database `soil_ai_db` exists.
2. Create/activate `.venv` and install dependencies:
   ```powershell
   .\.venv\Scripts\python.exe -m pip install -r requirements.txt
   .\.venv\Scripts\python.exe -m pip install torch torchvision --index-url https://download.pytorch.org/whl/cpu
   ```
3. Run Alembic migrations non-destructively:
   ```powershell
   .\.venv\Scripts\alembic.exe upgrade head
   ```
4. Provision the initial Administrator (one-time per database):
   ```powershell
   $env:BOOTSTRAP_ADMIN_EMAIL = "admin@example.com"
   $env:BOOTSTRAP_ADMIN_NAME = "SoilSense Administrator"
   $env:BOOTSTRAP_ADMIN_PASSWORD = "StrongPassword123"
   .\.venv\Scripts\python.exe -m scripts.provision_admin
   Remove-Item Env:BOOTSTRAP_ADMIN_PASSWORD
   ```
5. Start FastAPI backend:
   ```powershell
   .\.venv\Scripts\python.exe -m uvicorn backend.app.main:app --host 127.0.0.1 --port 8010 --reload
   ```

### B. Frontend (PowerShell)
```powershell
cd frontend
npm ci
npm run dev
```
Visit `http://localhost:3000`.

---

## 4. Production Deployment (Docker Compose + HTTPS Reverse Proxy)

### A. Build & Launch Containers
1. Create root `.env` with `APP_ENV=production`, `DEBUG=false`, strong secrets, SMTP credentials, and production `CORS_ORIGINS=https://your-domain`.
2. Build and start PostgreSQL, FastAPI, and Next.js:
   ```bash
   POSTGRES_PASSWORD="your-strong-db-password" docker compose up -d --build
   ```
3. Apply database migrations non-destructively (current Alembic head: `b4e8c2d91f30`):
   ```bash
   docker compose exec backend alembic upgrade head
   ```
4. Bootstrap the first Admin user (if empty):
   ```bash
   docker compose exec -e BOOTSTRAP_ADMIN_EMAIL="admin@example.com" \
     -e BOOTSTRAP_ADMIN_NAME="Admin" \
     -e BOOTSTRAP_ADMIN_PASSWORD="StrongPassword123" \
     backend python -m scripts.provision_admin
   ```

### B. Persistent Storage & Volumes
- **PostgreSQL Data**: Persisted in Docker named volume `postgres_data:/var/lib/postgresql/data`.
- **Soil Images & Processed Artifacts**: Persisted in `./data:/app/data` (`data/uploads/original` and `data/processed/*`). For stateless container hosting, set `STORAGE_BACKEND=s3` (or `gcs`) with `CLOUD_STORAGE_BUCKET`.

### C. HTTPS & Reverse Proxy Requirements
Live camera access (`navigator.mediaDevices.getUserMedia`), PWA service worker registration, and `Secure` auth cookies (`APP_ENV=production`) **require HTTPS**. Place Nginx, Caddy, or a cloud load balancer in front of port `3000` (and route `/api/*` through Next.js or directly to `:8010`) with TLS certificates:

```nginx
server {
    listen 443 ssl http2;
    server_name soilsense.example.com;

    client_max_body_size 15M;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_set_header Host $host;
        proxy_set_header Origin $http_origin;
        proxy_set_header X-Forwarded-Proto https;
    }
}
```

### D. Health-Check Verification
```bash
curl -f https://soilsense.example.com/api/health
```
Confirm HTTP `200` with `"status": "healthy"`, `"database": "connected"`, `"storage": "available"`, and trained model flags active.

---

## 5. CI/CD & Verification Commands
- **Frontend**:
  ```powershell
  cd frontend
  npx tsc --noEmit
  npm run lint
  npm run build
  ```
- **Backend & Integration Tests**:
  ```powershell
  .\.venv\Scripts\python.exe -m pytest backend\tests tests\integration -v
  ```

---

## 6. Troubleshooting Common Deployment Errors
| Symptom | Cause | Fix |
|---|---|---|
| ValidationError at startup in production | `APP_ENV=production` has `DEBUG=true`, short secrets, or missing SMTP fields | Set `DEBUG=false`, generate 32+ char `SECRET_KEY` and `OTP_HASH_SECRET`, set `SMTP_HOST` & `EMAIL_FROM` |
| Cookies ignored / immediate 401 after login | `APP_ENV=production` sets `Secure` cookies while accessed over `http://` | Serve over HTTPS or use `APP_ENV=development` strictly for local HTTP testing |
| Frontend proxy `500` / ECONNREFUSED in Docker | `BACKEND_URL` unset or unreachable | Ensure `BACKEND_URL=http://backend:8010` in `docker-compose.yml` |
| Camera button says HTTPS required | Browser blocks `getUserMedia` on non-localhost HTTP | Serve site over `https://` |
| `403 CSRF validation failed` on POST | Frontend URL origin missing from `CORS_ORIGINS` | Add exact scheme+host (`https://your-domain`) to `CORS_ORIGINS` |
