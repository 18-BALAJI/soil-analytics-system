"""Long-Term Soil Degradation Trend Predictor.

Uses chronological field records and scikit-learn LinearRegression to detect
multi-season nutrient depletion, pH drift, and organic matter decline, returning
projected next-season values and a Soil Degradation Risk Index (0-100).
"""

from __future__ import annotations

from typing import Any

import numpy as np
from sklearn.linear_model import LinearRegression

from backend.app.models.soil_record import SoilRecord


METRICS = ("nitrogen", "phosphorus", "potassium", "ph", "organic_matter", "moisture")


def analyze_soil_degradation_trends(
    records: list[SoilRecord],
    farm_field: str | None = None,
) -> dict[str, Any]:
    """Compute historical slopes, projections, and degradation risk index."""
    filtered = records
    if farm_field and farm_field.strip():
        target = farm_field.strip().lower()
        filtered = [
            r for r in records if (r.farm_field or "").strip().lower() == target
        ]

    ordered = sorted(filtered, key=lambda r: (r.created_at, r.id))
    count = len(ordered)

    if count == 0:
        return {
            "farm_field": farm_field,
            "sample_count": 0,
            "degradation_risk_index": None,
            "risk_level": "Insufficient Data",
            "trends": {},
            "series": [],
            "recommendations": [
                "Record at least 2 soil assessments for a field to track multi-season degradation trends."
            ],
        }

    series = [
        {
            "id": r.id,
            "sample_code": r.sample_code,
            "farm_field": r.farm_field,
            "created_at": r.created_at.isoformat() if r.created_at else None,
            "nitrogen": round(float(r.nitrogen), 2),
            "phosphorus": round(float(r.phosphorus), 2),
            "potassium": round(float(r.potassium), 2),
            "ph": round(float(r.ph), 2),
            "organic_matter": round(float(r.organic_matter), 2),
            "moisture": round(float(r.moisture), 2),
        }
        for r in ordered
    ]

    x = np.arange(count, dtype=np.float64).reshape(-1, 1)
    next_x = np.array([[float(count)]], dtype=np.float64)

    trends: dict[str, Any] = {}
    risk_points = 0.0

    for metric in METRICS:
        y = np.array([float(getattr(r, metric)) for r in ordered], dtype=np.float64)
        latest = float(y[-1])
        if count >= 2:
            reg = LinearRegression()
            reg.fit(x, y)
            slope = float(reg.coef_[0])
            projected = float(reg.predict(next_x)[0])
        else:
            slope = 0.0
            projected = latest

        # Clamp projected bounds to physical limits
        if metric == "ph":
            projected = max(0.0, min(14.0, projected))
        elif metric in {"organic_matter", "moisture"}:
            projected = max(0.0, min(100.0, projected))
        else:
            projected = max(0.0, min(2000.0, projected))

        if abs(slope) < 0.05:
            direction = "stable"
        elif slope > 0:
            direction = "increasing"
        else:
            direction = "declining"

        trends[metric] = {
            "latest": round(latest, 2),
            "slope_per_sample": round(slope, 3),
            "projected_next": round(projected, 2),
            "direction": direction,
        }

    # Compute Degradation Risk Index (0 = healthy/improving, 100 = severe degradation risk)
    if trends["nitrogen"]["slope_per_sample"] < -2.0:
        risk_points += 20.0
    if trends["nitrogen"]["latest"] < 80.0:
        risk_points += 15.0

    if trends["phosphorus"]["slope_per_sample"] < -1.0:
        risk_points += 15.0
    if trends["phosphorus"]["latest"] < 25.0:
        risk_points += 10.0

    if trends["potassium"]["slope_per_sample"] < -1.5:
        risk_points += 12.0
    if trends["potassium"]["latest"] < 50.0:
        risk_points += 8.0

    if trends["organic_matter"]["slope_per_sample"] < -0.05:
        risk_points += 18.0
    if trends["organic_matter"]["latest"] < 1.5:
        risk_points += 12.0

    latest_ph = trends["ph"]["latest"]
    if latest_ph < 5.5 or latest_ph > 8.0:
        risk_points += 15.0
    elif abs(latest_ph - 6.7) > 0.5 and abs(trends["ph"]["slope_per_sample"]) > 0.1:
        risk_points += 8.0

    risk_index = round(min(100.0, max(0.0, risk_points)), 1)
    if count < 2:
        risk_level = "Baseline Only (Needs >= 2 Samples)"
    elif risk_index >= 60:
        risk_level = "High Degradation Risk"
    elif risk_index >= 30:
        risk_level = "Moderate Degradation Risk"
    elif risk_index >= 10:
        risk_level = "Low Risk / Watch"
    else:
        risk_level = "Stable / Sustainable"

    recommendations: list[str] = []
    if count < 2:
        recommendations.append(
            "Only 1 sample found. Add follow-up seasonal tests for the same field to unlock regression forecasting."
        )
    if trends["organic_matter"]["direction"] == "declining" or trends["organic_matter"]["latest"] < 2.0:
        recommendations.append(
            "Organic matter is low or declining: incorporate crop residues, compost, or legume cover crops."
        )
    if trends["nitrogen"]["direction"] == "declining":
        recommendations.append(
            "Nitrogen reserves show a downward trend: schedule split N fertilization and legume rotation."
        )
    if trends["ph"]["latest"] < 5.8:
        recommendations.append(
            "Acidification detected: apply agricultural lime prior to the next cropping cycle."
        )
    elif trends["ph"]["latest"] > 7.8:
        recommendations.append(
            "Alkaline drift detected: apply gypsum and organic amendments to restore buffering capacity."
        )
    if not recommendations:
        recommendations.append(
            "Soil nutrients and organic carbon remain balanced across recorded samples. Maintain current crop rotation."
        )

    return {
        "farm_field": farm_field,
        "sample_count": count,
        "degradation_risk_index": risk_index,
        "risk_level": risk_level,
        "trends": trends,
        "series": series,
        "recommendations": recommendations,
    }
