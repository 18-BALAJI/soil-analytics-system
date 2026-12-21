
import logging
import os
from pathlib import Path

from fastapi import FastAPI
from fastapi.responses import JSONResponse

from backend.app.api.soil_records import router as soil_records_router
from backend.app.api.soil_images import router as soil_images_router
from backend.app.api.ml import router as ml_router
from backend.app.api.datasets import router as datasets_router
from backend.app.api.advisory import router as advisory_router
from backend.app.api.assessments import router as assessments_router
from backend.app.api.auth import router as auth_router
from backend.app.api.admin import router as admin_router
from backend.app.api.fields import router as fields_router

from fastapi.middleware.cors import CORSMiddleware
from fastapi import Request
from sqlalchemy import text
from backend.app.core.database import SessionLocal
from backend.app.core.config import settings
from backend.app.services.ml import (
    get_cnn_status,
    get_fertility_status,
    get_foliar_cnn_status,
    get_regression_status,
)
from backend.app.services.storage import get_storage_status

PROJECT_ROOT = Path(__file__).resolve().parents[2]
DATA_ROOT = PROJECT_ROOT / "data"
logger = logging.getLogger(__name__)

_is_prod_locked = settings.APP_ENV.lower() == "production" and not settings.DEBUG

app = FastAPI(
    title="Soil Analytics API",
    docs_url=None if _is_prod_locked else "/docs",
    redoc_url=None if _is_prod_locked else "/redoc",
    openapi_url=None if _is_prod_locked else "/openapi.json",
    description=(
        "Backend API for the AI-Powered Soil Analytics System for nutrient assessment, "
        "soil image processing, and crop advisory.\n\n"
        "### Quick start\n"
        "1. Use **POST `/api/soil-records/`** to save laboratory measurements, or "
        "**POST `/api/assessments/full`** to submit measurements with an optional image.\n"
        "2. Use the returned record ID with the soil record, image, or assessment endpoints.\n"
        "3. Try **GET `/api/soil-records/summary`** for dashboard aggregates and "
        "**GET `/health`** for service and dependency status.\n\n"
        "### Scope notes\n"
        "Soil image grading and foliar NPK deficiency screening use PyTorch ResNet-18 CNNs "
        "with Grad-CAM; tabular Soil Fertility (`Low / Medium / High Fertility`) uses "
        "`HistGradientBoostingClassifier` with `shap.TreeExplainer`. Crop suitability, "
        "Soil Health Index (SHI), and fertilizer dosages remain transparent rule-based heuristics. "
        "Endpoints enforce OTP-verified cookie authentication, CSRF protection, and role/owner scoping."
    ),
    version="1.0.0",
    openapi_tags=[
        {"name": "Authentication", "description": "OTP-verified account registration, sign-in, password reset, and rotating cookie-based sessions. Configure SMTP and the selected SMS gateway for live delivery."},
        {"name": "Administration", "description": "Administrator-only user and role management."},
        {
            "name": "System",
            "description": "Service entry point and readiness check, including database and local storage status.",
        },
        {
            "name": "Soil Records",
            "description": "Create, search, update, export, and evaluate laboratory soil records. The summary endpoint supplies dashboard aggregates.",
        },
        {
            "name": "Soil Images",
            "description": "Upload and manage soil images, retrieve processed variants, and inspect classical computer-vision measurements.",
        },
        {
            "name": "Combined Soil Assessments",
            "description": "Create or retrieve a soil record together with optional image processing, visual analysis, rule-based advisory, and separate ML nutrient predictions.",
        },
        {
            "name": "Machine Learning",
            "description": "Inspect trained model availability and request N/P/K deficiency classifications. Model output is separate from heuristic advisory results.",
        },
        {
            "name": "Crop & Soil Advisory",
            "description": "Browse supported crop profiles and calculate rule-based soil health and fertilizer recommendations.",
        },
        {
            "name": "Datasets",
            "description": "Inspect the curated image dataset manifest, statistics, records, particle-size distributions, and dataset image files.",
        },
    ],
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*", "X-CSRF-Token"],
)


@app.middleware("http")
async def enforce_cookie_csrf(request: Request, call_next):
    if request.method in {"POST", "PUT", "PATCH", "DELETE"} and (
        request.cookies.get("soil_access") or request.cookies.get("soil_refresh")
    ):
        origin = request.headers.get("origin")
        csrf_cookie = request.cookies.get("soil_csrf")
        csrf_header = request.headers.get("x-csrf-token")
        if (
            origin not in settings.cors_origin_list
            or not csrf_cookie
            or not csrf_header
            or not __import__("hmac").compare_digest(csrf_cookie, csrf_header)
        ):
            return JSONResponse(status_code=403, content={"detail": "CSRF validation failed."})
    return await call_next(request)

app.include_router(soil_records_router)
app.include_router(soil_images_router)
app.include_router(ml_router)
app.include_router(datasets_router)
app.include_router(advisory_router)
app.include_router(assessments_router)
app.include_router(auth_router)
app.include_router(admin_router)
app.include_router(fields_router)


@app.get("/", tags=["System"], summary="API welcome and status")
def root():
    """Return a small response confirming the API process is running."""
    return {
        "message": "Welcome to Soil Analytics System",
        "status": "running",
    }


@app.get("/health", tags=["System"], summary="Readiness and dependency health", include_in_schema=False)
@app.get("/api/health", tags=["Dashboard & health"], summary="Readiness and dependency health")
def health_check():
    """Check PostgreSQL connectivity and writable data storage; return 503 if degraded."""
    database = "unavailable"
    migration_head = None
    db = None
    try:
        db = SessionLocal()
        db.execute(text("SELECT 1"))
        database = "connected"
        migration_head = db.execute(
            text("SELECT version_num FROM alembic_version LIMIT 1")
        ).scalar_one_or_none()
    except Exception:
        logger.exception("Health check failed while querying PostgreSQL")
        database = "unavailable"
    finally:
        if db is not None:
            db.close()

    storage = (
        "available"
        if DATA_ROOT.is_dir() and os.access(DATA_ROOT, os.W_OK)
        else "unavailable"
    )
    healthy = database == "connected" and storage == "available"
    payload = {
        "status": "healthy" if healthy else "degraded",
        "application": "Soil Analytics System",
        "database": database,
        "storage": storage,
        "storage_backend": get_storage_status(),
        "cnn_classifier": get_cnn_status(),
        "foliar_npk_classifier": get_foliar_cnn_status(),
        "soil_fertility_classifier": get_fertility_status(),
        "npk_regression": get_regression_status(),
        "version": app.version,
        "migration_head": migration_head,
    }
    return payload if healthy else JSONResponse(status_code=503, content=payload)


