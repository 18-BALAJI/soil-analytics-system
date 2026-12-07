"""Crop Catalog & Rule-Based Agronomic Advisory API."""

from __future__ import annotations

from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel, Field

from backend.app.services.soil_advisory import CROP_DATABASE, evaluate_soil_health
from backend.app.services.voice import build_localized_advisory_text, synthesize_sarvam_tts

router = APIRouter(prefix="/api/advisory", tags=["Crop & Soil Advisory"])


class AdvisoryRecommendationRequest(BaseModel):
    nitrogen: float = Field(ge=0, le=2000)
    phosphorus: float = Field(ge=0, le=2000)
    potassium: float = Field(ge=0, le=2000)
    ph: float = Field(ge=0, le=14)
    organic_matter: float = Field(ge=0, le=100)
    moisture: float = Field(ge=0, le=100)
    season: str | None = Field(default=None, max_length=64)
    top_k: int = Field(default=10, ge=1, le=20)


@router.get("/crops")
def list_crops(
    category: str | None = Query(default=None, description="Filter by crop category substring"),
    season: str | None = Query(default=None, description="Filter by season substring (e.g. Kharif, Rabi)"),
):
    """Return supported crop agronomic profiles and target nutrient ranges."""
    crops = CROP_DATABASE
    if category and category.strip():
        term = category.strip().lower()
        crops = [c for c in crops if term in c["category"].lower()]
    if season and season.strip():
        term = season.strip().lower()
        crops = [c for c in crops if term in c["season"].lower()]
    return {"total": len(crops), "crops": crops}


@router.get("/crops/{crop_id}")
def get_crop_detail(crop_id: str):
    """Return agronomic threshold profile for a specific crop ID."""
    target = crop_id.strip().lower()
    crop = next((c for c in CROP_DATABASE if c["id"].lower() == target), None)
    if not crop:
        raise HTTPException(status_code=404, detail=f"Crop '{crop_id}' not found.")
    return crop


class AdvisorySpeakRequest(BaseModel):
    nitrogen: float = Field(ge=0, le=2000)
    phosphorus: float = Field(ge=0, le=2000)
    potassium: float = Field(ge=0, le=2000)
    ph: float = Field(ge=0, le=14)
    organic_matter: float = Field(ge=0, le=100)
    moisture: float = Field(ge=0, le=100)
    language: str = Field(default="en", pattern="^(en|hi|kn|en-IN|hi-IN|kn-IN)$")


@router.post("/speak")
def speak_advisory(payload: AdvisorySpeakRequest):
    """Generate localized Hindi/Kannada/English voice readout via Sarvam AI or browser TTS fallback."""
    result = evaluate_soil_health(
        nitrogen=payload.nitrogen,
        phosphorus=payload.phosphorus,
        potassium=payload.potassium,
        ph=payload.ph,
        organic_matter=payload.organic_matter,
        moisture=payload.moisture,
    )
    top_crop = result["crops"][0]["name"] if result["crops"] else "Balanced Rotation"
    fert = result["fertilizer_recommendations"]
    script = build_localized_advisory_text(
        language=payload.language,
        overall_shi=result["overall_shi"],
        rating=result["rating"],
        ph=payload.ph,
        nitrogen=payload.nitrogen,
        phosphorus=payload.phosphorus,
        potassium=payload.potassium,
        top_crop=top_crop,
        urea_kg_ha=fert["recommended_urea_kg_ha"],
        dap_kg_ha=fert["recommended_dap_kg_ha"],
        mop_kg_ha=fert["recommended_mop_kg_ha"],
    )
    return synthesize_sarvam_tts(script, language=payload.language)


@router.post("/recommend")
def recommend_crops_and_fertilizer(payload: AdvisoryRecommendationRequest):
    """Compute rule-based Soil Health Index, crop suitability rankings, and fertilizer plan."""
    result = evaluate_soil_health(
        nitrogen=payload.nitrogen,
        phosphorus=payload.phosphorus,
        potassium=payload.potassium,
        ph=payload.ph,
        organic_matter=payload.organic_matter,
        moisture=payload.moisture,
    )
    crops = result["crops"]
    if payload.season and payload.season.strip():
        term = payload.season.strip().lower()
        crops = [c for c in crops if term in c["season"].lower()]

    return {
        "advisory_type": "rule_based_heuristic",
        "overall_shi": result["overall_shi"],
        "rating": result["rating"],
        "rating_color": result["rating_color"],
        "parameters": result["parameters"],
        "crops": crops[: payload.top_k],
        "fertilizer_recommendations": result["fertilizer_recommendations"],
    }
