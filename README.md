# AI-Powered Soil Analytics System (SoilSense AI)

An enterprise AI-powered platform for precision soil nutrient assessment, computer-vision soil texture classification, and intelligent crop advisory.

## Technology Stack

- **Frontend**: Next.js 16 (React 19, TypeScript, Tailwind CSS v4, Recharts, Lucide Icons)
- **Backend**: Python 3.13, FastAPI, SQLAlchemy 2, Pydantic v2
- **Database**: PostgreSQL with Alembic database migrations
- **Image Processing & Vision**: OpenCV, Pillow (exif-transposition, Lanczos resampling, color space analysis, edge/texture density)
- **Soil Intelligence Engine**: Multi-parameter Soil Health Index (SHI), agronomic deficit calculators, and 10-crop suitability matching

## System Architecture & Features

1. **Executive Soil Health Dashboard (`/dashboard`)**:
   - Real-time KPI telemetry (Total samples, pH distribution, NPK macronutrient averages, moisture, organic carbon).
   - Recharts visual benchmarks (Macronutrients vs. Agronomic Ideal targets, pH trend curve with optimal safety band).
   - Recent field assessments table and instant CSV export.

2. **AI Soil Health Diagnostic & Crop Advisory (`/analysis`)**:
   - Laboratory measurements input with instant field scenario presets (Alluvial Loam, Acidic Red Soil, Alkaline Vertisol).
   - Real-time debounced AI evaluation generating live Soil Health Score (0–100) and specific agronomic warnings.
   - 10-Crop suitability ranking (Wheat, Rice, Maize, Cotton, Potato, Tomato, Soybean, Sugarcane, Groundnut, Millets) with detailed fertilizer treatment plans.
   - Dual-mode image ingestion: drag-and-drop file upload & live environment-facing camera capture.

3. **Field Test Records Repository (`/records`)**:
   - Searchable, filterable historical database with pH category chips (Optimal, Acidic, Alkaline).
   - Slide-over inspection drawer with full agronomic report and editable values.
   - Direct CSV telemetry export (`/api/soil-records/export/csv`).

4. **Soil Vision Gallery (`/images`)**:
   - Gallery with hover zoom preview and dataset tags.
   - Interactive inspection modal featuring side-by-side comparison (Original vs. 224x224 CNN preprocessed).
   - OpenCV feature analysis: dominant soil color hex swatch, soil darkness/humus indicator, estimated physical texture class, edge roughness %, and lighting uniformity.

5. **Platform Configuration & Health (`/settings`)**:
   - Live backend ping, PostgreSQL connection verification, and Alembic schema tracking.

## Running the Application

### 1. Backend Service (FastAPI)

```powershell
cd E:\Projects\soil-analytics-system
.\.venv\Scripts\python.exe -m uvicorn backend.app.main:app --host 127.0.0.1 --port 8010
```

### 2. Frontend Application (Next.js)

```powershell
cd E:\Projects\soil-analytics-system\frontend
npm run dev
```

Visit [http://localhost:3000](http://localhost:3000) in your browser.
Interactive API documentation is accessible at [http://127.0.0.1:8010/docs](http://127.0.0.1:8010/docs).

## Authentication setup

Authentication uses verified email or mobile OTP, scrypt password hashes, short-lived signed access cookies, and rotating opaque refresh cookies. Passwords must be at least 5 characters and are limited to 128 characters. Browser API calls pass through the Next.js same-origin `/api/*` proxy; authorization is enforced by FastAPI on each protected request.

1. Install the backend dependencies, including the phone-number validation package:

   ```powershell
   .\.venv\Scripts\python.exe -m pip install -r requirements.txt
   ```

2. Apply the additive auth/ownership migration. Existing soil tables and rows are retained; legacy unowned rows are available to ADMIN and AGRONOMIST roles.

   ```powershell
   $env:DEBUG = "true"
   .\.venv\Scripts\alembic.exe upgrade head
   ```

3. Configure SMTP and `SMS_PROVIDER=2factor` credentials from `.env.example`. Configure your sender/header and compliant OTP message text in the 2Factor account. The adapter posts the app-generated OTP through 2Factor’s [documented SMS OTP endpoint](https://www.2factor.in/API/DOCS/SMS_OTP.html), while this app retains hashed OTP state and verifies expiry and one-time use. For isolated development only, set `OTP_DELIVERY_PROVIDER=console`; codes are written to the backend log and are never returned by the API. A missing or failed live provider returns an error rather than claiming delivery.

4. Provision the first administrator from a secure PowerShell session. This one-time command reads credentials from environment variables and refuses to create a second bootstrap admin:

   ```powershell
   $env:BOOTSTRAP_ADMIN_EMAIL = "admin@example.com"
   $env:BOOTSTRAP_ADMIN_NAME = "SoilSense Administrator"
   $env:BOOTSTRAP_ADMIN_PASSWORD = "AtLeast5Chars"
   .\.venv\Scripts\python.exe -m scripts.provision_admin
   Remove-Item Env:BOOTSTRAP_ADMIN_PASSWORD
   ```

5. Start the backend and frontend as above. Create Farmer and Agronomist accounts through `/register`; new public registrations are always assigned FARMER. Only an existing administrator can change roles at `/api/admin/users/{user_id}/role`.

Production requires unique random `SECRET_KEY` and `OTP_HASH_SECRET` values of at least 32 characters, working SMTP settings, a 2Factor API key, HTTPS, and `APP_ENV=production`. Do not use the console provider in production.
