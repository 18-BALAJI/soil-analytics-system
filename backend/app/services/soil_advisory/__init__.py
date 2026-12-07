from backend.app.services.soil_advisory.engine import evaluate_soil_health, CROP_DATABASE
from backend.app.services.soil_advisory.trends import analyze_soil_degradation_trends

__all__ = ["evaluate_soil_health", "CROP_DATABASE", "analyze_soil_degradation_trends"]
