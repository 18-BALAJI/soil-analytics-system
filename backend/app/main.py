
import logging
import os
from pathlib import Path

from fastapi import FastAPI
from fastapi.responses import JSONResponse

from backend.app.api.soil_records import router as soil_records_router
from backend.app.api.soil_images import router as soil_images_router

from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text
from backend.app.core.database import SessionLocal
from backend.app.core.config import settings

PROJECT_ROOT = Path(__file__).resolve().parents[2]
DATA_ROOT = PROJECT_ROOT / "data"
logger = logging.getLogger(__name__)

app = FastAPI(
    title="AI-Powered Soil Analytics System",
    description=(
        "AI-powered soil nutrient assessment "
        "and intelligent crop advisory platform."
    ),
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(soil_records_router)
app.include_router(soil_images_router)


@app.get("/")
def root():
    return {
        "message": "Welcome to Soil Analytics System",
        "status": "running",
    }


@app.get("/health")
def health_check():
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
        "version": app.version,
        "migration_head": migration_head,
    }
    return payload if healthy else JSONResponse(status_code=503, content=payload)


