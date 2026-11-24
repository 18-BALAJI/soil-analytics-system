
from fastapi import FastAPI

from backend.app.api.soil_records import router as soil_records_router

from fastapi.middleware.cors import CORSMiddleware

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
    allow_origins=[
        "http://localhost:3000",
        "http://127.0.0.1:3000",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(soil_records_router)


@app.get("/")
def root():
    return {
        "message": "Welcome to Soil Analytics System",
        "status": "running",
    }


@app.get("/health")
def health_check():
    return {
        "status": "healthy",
        "application": "Soil Analytics System",
    }


