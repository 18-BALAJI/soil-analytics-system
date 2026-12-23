"""Long-Term Soil Degradation Trend Predictor.

Uses chronological field records and scikit-learn LinearRegression to detect
multi-season nutrient depletion, pH drift, and organic matter decline, returning
projected next-season values and a Soil Degradation Risk Index (0-100).
"""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Any

import numpy as np

from backend.app.models.soil_record import SoilRecord
from backend.app.services.soil_advisory.engine import evaluate_soil_health


METRICS = ("nitrogen", "phosphorus", "potassium", "ph", "organic_matter", "moisture")


def _to_utc_timestamp(dt: datetime | None) -> float | None:
    if dt is None:
        return None
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc).timestamp()
    return dt.astimezone(timezone.utc).timestamp()


def analyze_soil_degradation_trends(
    records: list[SoilRecord],
    farm_field: str | None = None,
) -> dict[str, Any]:
    """Compute chronological slopes, historical SHI trajectory, projections, and degradation risk index."""
    from sklearn.linear_model import LinearRegression

    filtered = records
    if farm_field and farm_field.strip():
        target = farm_field.strip().lower()
        filtered = [
            r for r in records if (r.farm_field or "").strip().lower() == target
        ]

    ordered = sorted(
        filtered,
        key=lambda r: (_to_utc_timestamp(getattr(r, "created_at", None)) or 0.0, getattr(r, "id", 0)),
    )
    count = len(ordered)

    if count == 0:
        return {
            "farm_field": farm_field,
            "sample_count": 0,
            "model_type": "ols_chronological_heuristic",
            "time_axis_mode": "none",
            "observation_span_days": 0.0,
            "degradation_risk_index": None,
            "risk_level": "Insufficient Data",
            "trends": {},
            "shi_trend": None,
            "series": [],
            "recommendations": [
                "Record at least 2 soil assessments for a field to track multi-season degradation trends."
            ],
            "limitations": [
                "Minimum 2 chronological field samples required to estimate rate of change."
            ],
        }

    timestamps = [_to_utc_timestamp(getattr(r, "created_at", None)) for r in ordered]
    has_valid_timestamps = all(ts is not None for ts in timestamps)
    if has_valid_timestamps and count >= 2:
        t0 = timestamps[0]
        elapsed_days = [(ts - t0) / 86400.0 for ts in timestamps]  # type: ignore[operator]
        span_days = float(max(elapsed_days) - min(elapsed_days))
    else:
        elapsed_days = [0.0 for _ in ordered]
        span_days = 0.0

    use_chronological = has_valid_timestamps and span_days >= 0.01
    if use_chronological:
        x = np.array(elapsed_days, dtype=np.float64).reshape(-1, 1)
        avg_interval_days = span_days / max(count - 1, 1)
        horizon_days = 30.0
        next_x = np.array([[elapsed_days[-1] + horizon_days]], dtype=np.float64)
        time_axis_mode = "elapsed_sampling_days"
    else:
        x = np.arange(count, dtype=np.float64).reshape(-1, 1)
        avg_interval_days = 0.0
        horizon_days = 0.0
        next_x = np.array([[float(count)]], dtype=np.float64)
        time_axis_mode = "ordinal_fallback_same_timestamp"

    series = []
    shi_values: list[float] = []
    for idx, r in enumerate(ordered):
        n_val = float(r.nitrogen)
        p_val = float(r.phosphorus)
        k_val = float(r.potassium)
        ph_val = float(r.ph)
        om_val = float(r.organic_matter)
        m_val = float(r.moisture)
        shi_score = float(evaluate_soil_health(n_val, p_val, k_val, ph_val, om_val, m_val)["overall_shi"])
        shi_values.append(shi_score)
        series.append(
            {
                "id": r.id,
                "sample_code": r.sample_code,
                "farm_field": r.farm_field,
                "created_at": r.created_at.isoformat() if r.created_at else None,
                "elapsed_days": round(elapsed_days[idx], 2),
                "overall_shi": shi_score,
                "nitrogen": round(n_val, 2),
                "phosphorus": round(p_val, 2),
                "potassium": round(k_val, 2),
                "ph": round(ph_val, 2),
                "organic_matter": round(om_val, 2),
                "moisture": round(m_val, 2),
            }
        )

    trends: dict[str, Any] = {}
    risk_points = 0.0

    for metric in METRICS:
        y = np.array([float(getattr(r, metric)) for r in ordered], dtype=np.float64)
        latest = float(y[-1])
        r2_score = 0.0
        if count >= 2:
            reg = LinearRegression()
            reg.fit(x, y)
            raw_slope = float(reg.coef_[0])
            projected = float(reg.predict(next_x)[0])
            if np.std(y) > 1e-9:
                r2_score = float(max(0.0, min(1.0, reg.score(x, y))))
            else:
                r2_score = 1.0
            if use_chronological:
                slope_per_30d = raw_slope * 30.0
                slope_per_sample = raw_slope * avg_interval_days
            else:
                slope_per_30d = 0.0
                slope_per_sample = raw_slope
        else:
            slope_per_30d = 0.0
            slope_per_sample = 0.0
            projected = latest

        # Clamp projected bounds to physical limits
        if metric == "ph":
            projected = max(0.0, min(14.0, projected))
        elif metric in {"organic_matter", "moisture"}:
            projected = max(0.0, min(100.0, projected))
        else:
            projected = max(0.0, min(2000.0, projected))

        directional_slope = slope_per_30d if use_chronological else slope_per_sample
        if abs(directional_slope) < 0.05:
            direction = "stable"
        elif directional_slope > 0:
            direction = "increasing"
        else:
            direction = "declining"

        trends[metric] = {
            "latest": round(latest, 2),
            "slope_per_sample": round(slope_per_sample, 3),
            "slope_per_30_days": round(slope_per_30d, 3),
            "r2": round(r2_score, 3),
            "projected_next": round(projected, 2),
            "direction": direction,
        }

    # Historical Soil Health Index trajectory summary
    shi_arr = np.array(shi_values, dtype=np.float64)
    latest_shi = float(shi_arr[-1])
    shi_slope_30d = 0.0
    shi_r2 = 0.0
    if count >= 2:
        shi_reg = LinearRegression()
        shi_reg.fit(x, shi_arr)
        shi_r2 = float(max(0.0, min(1.0, shi_reg.score(x, shi_arr)))) if np.std(shi_arr) > 1e-9 else 1.0
        shi_slope_30d = float(shi_reg.coef_[0]) * 30.0 if use_chronological else float(shi_reg.coef_[0])
    shi_trend = {
        "first_shi": round(float(shi_arr[0]), 1),
        "latest_shi": round(latest_shi, 1),
        "delta_shi": round(latest_shi - float(shi_arr[0]), 1),
        "slope_per_30_days": round(shi_slope_30d, 2),
        "r2": round(shi_r2, 3),
    }

    # Compute Degradation Risk Index heuristic (0 = healthy/improving, 100 = severe degradation risk)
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

    confidence_label = "low" if count < 3 else ("moderate" if count < 5 else "informative")
    limitations = [
        "Heuristic OLS trend summary (NOT a predictive biophysical crop-simulation or ML model).",
        f"Projection horizon limited to {int(horizon_days)} days from last sample; linear trends do not account for sudden fertilizer inputs, heavy rainfall leaching, or crop uptake shifts.",
    ]
    if not use_chronological and count >= 2:
        limitations.append(
            "Samples share nearly identical timestamps; slopes fell back to sample order rather than elapsed calendar days."
        )

    return {
        "farm_field": farm_field,
        "sample_count": count,
        "model_type": "ols_chronological_heuristic",
        "time_axis_mode": time_axis_mode,
        "observation_span_days": round(span_days, 2),
        "forecast_horizon_days": int(horizon_days),
        "trend_confidence": confidence_label,
        "degradation_risk_index": risk_index,
        "risk_level": risk_level,
        "shi_trend": shi_trend,
        "trends": trends,
        "series": series,
        "recommendations": recommendations,
        "limitations": limitations,
    }
