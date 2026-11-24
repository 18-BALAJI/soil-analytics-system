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
