"""Soil Health & Crop Advisory Engine.

Provides agronomic evaluation, soil health indexing, nutrient deficit calculation,
and crop suitability scoring based on standard agricultural research guidelines.
"""

from typing import Any


CROP_DATABASE = [
    {
        "id": "wheat",
        "name": "Wheat",
        "category": "Cereal Grain",
        "ideal_ph": (6.0, 7.5),
        "ideal_n": (100, 160),
        "ideal_p": (30, 60),
        "ideal_k": (40, 80),
        "ideal_moisture": (18, 32),
        "season": "Rabi (Winter)",
        "description": "Well-adapted to well-drained loamy soils with neutral pH and balanced nitrogen.",
        "fertilizer_plan": "Basal DAP at sowing; top-dress Urea in two splits at CRI and flowering stage.",
    },
    {
        "id": "rice",
        "name": "Rice / Paddy",
        "category": "Cereal Grain",
        "ideal_ph": (5.5, 7.2),
        "ideal_n": (110, 170),
        "ideal_p": (30, 55),
        "ideal_k": (40, 70),
        "ideal_moisture": (30, 65),
        "season": "Kharif (Monsoon)",
        "description": "Thrives in heavy clay loam or clay soils with high water retention capacity.",
        "fertilizer_plan": "Apply NPK (120:60:40 kg/ha); split Nitrogen application during tillering and panicle initiation.",
    },
    {
        "id": "maize",
        "name": "Maize (Corn)",
        "category": "Cereal Grain",
        "ideal_ph": (5.8, 7.5),
        "ideal_n": (120, 190),
        "ideal_p": (45, 80),
        "ideal_k": (60, 110),
        "ideal_moisture": (20, 38),
        "season": "Kharif / Rabi",
        "description": "High nutrient feeder requiring fertile, well-aerated sandy loam to silt loam soils.",
        "fertilizer_plan": "Apply 120-150 kg/ha Nitrogen with balanced zinc sulfate and potash to support ear development.",
    },
    {
        "id": "cotton",
        "name": "Cotton",
        "category": "Cash / Fiber Crop",
        "ideal_ph": (6.0, 8.0),
        "ideal_n": (80, 130),
        "ideal_p": (35, 65),
        "ideal_k": (50, 95),
        "ideal_moisture": (18, 30),
        "season": "Kharif",
        "description": "Deep-rooted crop well suited to deep black soils (vertisols) or alluvial loam.",
        "fertilizer_plan": "Balanced NPK (80:40:40 kg/ha) with supplemental boron and magnesium during boll formation.",
    },
    {
        "id": "potato",
        "name": "Potato",
        "category": "Tuber / Vegetable",
        "ideal_ph": (5.0, 6.5),
        "ideal_n": (120, 180),
        "ideal_p": (60, 110),
        "ideal_k": (100, 160),
        "ideal_moisture": (22, 35),
        "season": "Rabi (Winter)",
        "description": "Prefers slightly acidic, loose, friable soils high in potassium and organic matter.",
        "fertilizer_plan": "High potassium demand (MOP/SOP); avoid over-liming to prevent potato common scab.",
    },
    {
        "id": "tomato",
        "name": "Tomato",
        "category": "Vegetable / Cash Crop",
        "ideal_ph": (6.0, 7.0),
        "ideal_n": (90, 150),
        "ideal_p": (50, 90),
        "ideal_k": (80, 140),
        "ideal_moisture": (20, 32),
        "season": "Year-round / Rabi",
        "description": "Sensitive to waterlogging; requires rich loam with good organic matter and calcium availability.",
        "fertilizer_plan": "Apply calcium nitrate to prevent blossom end rot, alongside steady N-P-K fertigation.",
    },
    {
        "id": "soybean",
        "name": "Soybean",
        "category": "Legume / Oilseed",
        "ideal_ph": (6.0, 7.2),
        "ideal_n": (20, 50),
        "ideal_p": (40, 75),
        "ideal_k": (50, 90),
        "ideal_moisture": (20, 35),
        "season": "Kharif",
        "description": "Fixes atmospheric nitrogen through symbiotic rhizobia; requires adequate phosphorus.",
        "fertilizer_plan": "Rhizobium culture seed treatment with Single Super Phosphate (SSP) for sulfur and phosphorus.",
    },
    {
        "id": "sugarcane",
        "name": "Sugarcane",
        "category": "Commercial Crop",
        "ideal_ph": (6.5, 7.8),
        "ideal_n": (150, 260),
        "ideal_p": (50, 95),
        "ideal_k": (100, 190),
        "ideal_moisture": (25, 45),
        "season": "Perennial / Annual",
        "description": "Long duration heavy-feeder crop requiring rich loam soils and abundant organic matter.",
        "fertilizer_plan": "High nitrogen (250 kg/ha) split in 3-4 doses with heavy potash application for sugar recovery.",
    },
    {
        "id": "groundnut",
        "name": "Groundnut (Peanut)",
        "category": "Legume / Oilseed",
        "ideal_ph": (5.8, 6.8),
        "ideal_n": (20, 45),
        "ideal_p": (40, 70),
        "ideal_k": (45, 80),
        "ideal_moisture": (15, 28),
        "season": "Kharif / Summer",
        "description": "Prefers well-drained, light sandy loam to facilitate pod penetration and harvesting.",
        "fertilizer_plan": "Apply Gypsum at 400 kg/ha at pegging stage for essential calcium and sulfur pod filling.",
    },
    {
        "id": "millets",
        "name": "Millets (Pearl / Finger Millet)",
        "category": "Dryland Cereal",
        "ideal_ph": (5.5, 8.2),
        "ideal_n": (40, 90),
        "ideal_p": (20, 50),
        "ideal_k": (30, 60),
        "ideal_moisture": (12, 25),
        "season": "Kharif / Dryland",
        "description": "Extremely drought-resilient crop that performs well in marginal, low-fertility soils.",
        "fertilizer_plan": "Moderate nitrogen (40-60 kg/ha) and farmyard manure; minimal chemical inputs needed.",
    },
]


def _score_range(val: float, ideal_min: float, ideal_max: float, tolerance: float = 0.5) -> float:
    """Calculate 0-100 score based on how close value is to ideal range."""
    if ideal_min <= val <= ideal_max:
        return 100.0
    if val < ideal_min:
        diff = ideal_min - val
        span = max(ideal_min * tolerance, 1.0)
        return max(0.0, 100.0 - (diff / span) * 100.0)
    else:
        diff = val - ideal_max
        span = max(ideal_max * tolerance, 1.0)
        return max(0.0, 100.0 - (diff / span) * 100.0)


def evaluate_soil_health(
    nitrogen: float,
    phosphorus: float,
    potassium: float,
    ph: float,
    organic_matter: float,
    moisture: float,
) -> dict[str, Any]:
    """Perform comprehensive agronomic evaluation and compute Soil Health Index."""
    # 1. pH evaluation
    if ph < 5.0:
        ph_status = "Strongly Acidic"
        ph_level = "critical"
        ph_advice = "Heavy acidity limits nutrient uptake. Apply agricultural lime (calcium carbonate) at 2-3 tons/ha."
        ph_score = 40.0
    elif ph < 6.0:
        ph_status = "Moderately Acidic"
        ph_level = "warning"
        ph_advice = "Moderate acidity. Apply agricultural lime or dolomite at 1-1.5 tons/ha prior to sowing."
        ph_score = 75.0
    elif ph <= 7.3:
        ph_status = "Optimal / Neutral"
        ph_level = "optimal"
        ph_advice = "Ideal pH range for maximum soil macro- and micronutrient bioavailability."
        ph_score = 100.0
    elif ph <= 8.2:
        ph_status = "Moderately Alkaline"
        ph_level = "warning"
        ph_advice = "Slightly alkaline. Micronutrients like Zinc and Iron may be bound. Apply sulfur or acidifying fertilizers."
        ph_score = 75.0
    else:
        ph_status = "Strongly Alkaline"
        ph_level = "critical"
        ph_advice = "High alkalinity/sodicity. Apply gypsum (calcium sulfate) and incorporate abundant organic mulch/green manure."
        ph_score = 45.0

    # 2. Nitrogen evaluation (mg/kg)
    if nitrogen < 60:
        n_status = "Severely Deficient"
        n_level = "critical"
        n_advice = "Apply quick-release Nitrogen (Urea 80-100 kg/ha) or well-composted poultry manure."
        n_score = 35.0
    elif nitrogen < 110:
        n_status = "Deficient"
        n_level = "warning"
        n_advice = "Nitrogen is below recommended baseline. Supplement with split Urea or organic compost."
        n_score = 70.0
    elif nitrogen <= 220:
        n_status = "Optimal"
        n_level = "optimal"
        n_advice = "Sufficient nitrogen content for healthy vegetative growth and canopy development."
        n_score = 100.0
    else:
        n_status = "Excessive"
        n_level = "warning"
        n_advice = "Excess nitrogen risks lush foliage, pest vulnerability, and delayed maturity. Reduce N fertilizers."
        n_score = 65.0

    # 3. Phosphorus evaluation (mg/kg)
    if phosphorus < 20:
        p_status = "Deficient"
        p_level = "critical"
        p_advice = "Phosphorus deficit limits root proliferation. Apply Single Super Phosphate (SSP) or DAP at basal dressing."
        p_score = 40.0
    elif phosphorus <= 65:
        p_status = "Optimal"
        p_level = "optimal"
        p_advice = "Optimal available phosphorus to support vigorous rooting and flowering."
        p_score = 100.0
    elif phosphorus <= 120:
        p_status = "High"
        p_level = "optimal"
        p_advice = "High soil phosphorus reserves. Maintain current management without adding excess phosphate."
        p_score = 85.0
    else:
        p_status = "Excessive"
        p_level = "warning"
        p_advice = "Unusually high phosphorus. Risk of binding Zinc and Iron. Avoid phosphate inputs this season."
        p_score = 60.0

    # 4. Potassium evaluation (mg/kg)
    if potassium < 50:
        k_status = "Deficient"
        k_level = "critical"
        k_advice = "Critical potassium deficiency. Apply Muriate of Potash (MOP) at 50-70 kg/ha for disease resistance."
        k_score = 40.0
    elif potassium <= 160:
        k_status = "Optimal"
        k_level = "optimal"
        k_advice = "Optimal potassium levels for stomatal regulation, grain filling, and drought tolerance."
        k_score = 100.0
    elif potassium <= 280:
        k_status = "High"
        k_level = "optimal"
        k_advice = "Strong potassium reserves; excellent for high-demand tuber and fruit crops."
        k_score = 90.0
    else:
        k_status = "Excessive"
        k_level = "warning"
        k_advice = "Excessive potassium may suppress Magnesium and Calcium absorption."
        k_score = 65.0

    # 5. Organic Matter (%)
    if organic_matter < 1.0:
        om_status = "Very Low / Depleted"
        om_level = "critical"
        om_advice = "Soil organic carbon is depleted. Heavy application of FYM (10-15 t/ha) or green manure (Dhaincha/Sunnhemp) needed."
        om_score = 30.0
    elif organic_matter < 2.2:
        om_status = "Moderate"
        om_level = "warning"
        om_advice = "Moderate organic matter. Incorporate crop residues and apply vermicompost."
        om_score = 75.0
    elif organic_matter <= 5.0:
        om_status = "Optimal"
        om_level = "optimal"
        om_advice = "Healthy microbial biomass, excellent cation exchange capacity (CEC), and soil crumb structure."
        om_score = 100.0
    else:
        om_status = "Very High"
        om_level = "optimal"
        om_advice = "Rich organic peaty/humic soil with outstanding biological activity."
        om_score = 95.0

    # 6. Moisture (%)
    if moisture < 12:
        m_status = "Very Dry"
        m_level = "critical"
        m_advice = "Low soil moisture; below optimal wilting point. Immediate irrigation or mulch cover required."
        m_score = 45.0
    elif moisture <= 32:
        m_status = "Optimal"
        m_level = "optimal"
        m_advice = "Favorable moisture level for standard seed germination and tillage."
        m_score = 100.0
    elif moisture <= 50:
        m_status = "High"
        m_level = "optimal"
        m_advice = "High moisture content; ideal for paddy or moisture-loving crops, monitor drainage for others."
        m_score = 80.0
    else:
        m_status = "Waterlogged"
        m_level = "warning"
        m_advice = "Soil is waterlogged/saturated. Implement drainage channels to avoid anaerobic root rot."
        m_score = 50.0

    # Composite Soil Health Index (SHI)
    # Weights: pH 20%, N 20%, P 20%, K 15%, OM 15%, Moisture 10%
    overall_shi = (
        ph_score * 0.20
        + n_score * 0.20
        + p_score * 0.20
        + k_score * 0.15
        + om_score * 0.15
        + m_score * 0.10
    )
    overall_shi = round(min(100.0, max(0.0, overall_shi)), 1)

    if overall_shi >= 85:
        rating = "Excellent / High Fertility"
        rating_color = "emerald"
    elif overall_shi >= 70:
        rating = "Good / Productive"
        rating_color = "teal"
    elif overall_shi >= 50:
        rating = "Moderate / Needs Amendment"
        rating_color = "amber"
    else:
        rating = "Degraded / Substantial Intervention Required"
        rating_color = "rose"

    # Crop suitability matching
    crop_evaluations = []
    for crop in CROP_DATABASE:
        ph_m = _score_range(ph, crop["ideal_ph"][0], crop["ideal_ph"][1], tolerance=0.4)
        n_m = _score_range(nitrogen, crop["ideal_n"][0], crop["ideal_n"][1], tolerance=0.7)
        p_m = _score_range(phosphorus, crop["ideal_p"][0], crop["ideal_p"][1], tolerance=0.7)
        k_m = _score_range(potassium, crop["ideal_k"][0], crop["ideal_k"][1], tolerance=0.7)
        m_m = _score_range(moisture, crop["ideal_moisture"][0], crop["ideal_moisture"][1], tolerance=0.6)

        # Weighted match score
        suitability = ph_m * 0.30 + n_m * 0.25 + p_m * 0.15 + k_m * 0.15 + m_m * 0.15
        suitability = round(suitability, 1)

        if suitability >= 80:
            category = "Highly Recommended"
        elif suitability >= 60:
            category = "Suitable with Amendments"
        else:
            category = "Not Recommended"

        limiting_factors: list[str] = []
        if ph < crop["ideal_ph"][0] or ph > crop["ideal_ph"][1]:
            limiting_factors.append(
                f"Soil pH ({ph:.1f}) outside ideal {crop['ideal_ph'][0]}-{crop['ideal_ph'][1]} window"
            )
        if nitrogen < crop["ideal_n"][0]:
            limiting_factors.append(
                f"Nitrogen ({nitrogen:.0f} mg/kg) below target {crop['ideal_n'][0]}-{crop['ideal_n'][1]} mg/kg"
            )
        if phosphorus < crop["ideal_p"][0]:
            limiting_factors.append(
                f"Phosphorus ({phosphorus:.0f} mg/kg) below target {crop['ideal_p'][0]}-{crop['ideal_p'][1]} mg/kg"
            )
        if potassium < crop["ideal_k"][0]:
            limiting_factors.append(
                f"Potassium ({potassium:.0f} mg/kg) below target {crop['ideal_k'][0]}-{crop['ideal_k'][1]} mg/kg"
            )
        if moisture < crop["ideal_moisture"][0] or moisture > crop["ideal_moisture"][1]:
            limiting_factors.append(
                f"Moisture ({moisture:.0f}%) outside {crop['ideal_moisture'][0]}-{crop['ideal_moisture'][1]}% range"
            )

        if not limiting_factors:
            match_explanation = (
                f"pH, N-P-K, and moisture all align cleanly with {crop['name']} thresholds for {crop['season']}."
            )
        else:
            match_explanation = f"Key adjustments for {crop['name']}: " + "; ".join(limiting_factors[:3]) + "."

        crop_evaluations.append({
            "id": crop["id"],
            "name": crop["name"],
            "category": crop["category"],
            "season": crop["season"],
            "suitability_score": suitability,
            "recommendation_category": category,
            "description": crop["description"],
            "fertilizer_plan": crop["fertilizer_plan"],
            "parameter_scores": {
                "ph": round(ph_m, 1),
                "nitrogen": round(n_m, 1),
                "phosphorus": round(p_m, 1),
                "potassium": round(k_m, 1),
                "moisture": round(m_m, 1),
            },
            "limiting_factors": limiting_factors,
            "match_explanation": match_explanation,
            "regional_seasonal_note": (
                f"General Indian/tropical cultivar heuristic for {crop['season']}; confirm local rainfall & variety with district KVK."
            ),
        })

    crop_evaluations.sort(key=lambda c: c["suitability_score"], reverse=True)

    # Fertilizer deficit calculation (kg/ha heuristic from mg/kg target gap)
    # 1 mg/kg in topsoil (~15 cm plow layer, ~2.24M kg/ha) approximates ~2.24 kg/ha elemental reserve;
    # conservative deficit gap rates below avoid over-dosing when DAP also contributes 18% Nitrogen.
    target_n = 140.0
    target_p = 50.0
    target_k = 75.0

    n_deficit = max(0.0, round(target_n - nitrogen, 1)) if nitrogen <= 220 else 0.0
    p_deficit = max(0.0, round(target_p - phosphorus, 1)) if phosphorus <= 120 else 0.0
    k_deficit = max(0.0, round(target_k - potassium, 1)) if potassium <= 280 else 0.0

    # DAP has 46% P2O5 and 18% N; credit DAP N toward elemental Nitrogen gap before Urea sizing
    dap_rec = round(p_deficit * 2.17, 1) if phosphorus < 50 else 0.0
    dap_n_credit = round(dap_rec * 0.18, 1)
    net_n_gap = max(0.0, n_deficit - dap_n_credit)
    urea_rec = round(net_n_gap * 2.17, 1) if nitrogen < 140 else 0.0
    mop_rec = round(k_deficit * 1.67, 1) if potassium < 75 else 0.0

    cautions: list[str] = []
    if ph < 5.5 or ph > 8.0:
        cautions.append(
            f"Measured pH ({ph:.1f}) sits outside neutral range (5.5-8.0); amend pH (lime/gypsum) before heavy fertilizer outlays."
        )
    if nitrogen > 220 or phosphorus > 120 or potassium > 280:
        cautions.append(
            "One or more macronutrients exceed sufficiency limits; withhold matching chemical nutrient inputs to avoid leaching or micronutrient lockup."
        )
    if nitrogen < 60 or phosphorus < 20 or potassium < 50:
        cautions.append(
            "Severe nutrient deficit detected; confirm crop-specific target dose with an agronomist or district soil testing lab."
        )

    application_schedule = [
        {
            "stage": "Basal Application (At Sowing / Transplanting)",
            "urea_kg_ha": round(urea_rec * 0.50, 1),
            "dap_kg_ha": dap_rec,
            "mop_kg_ha": mop_rec,
            "timing": "Day 0 — incorporate into root zone before sowing.",
        },
        {
            "stage": "First Top-Dressing (Vegetative / Tillering Stage)",
            "urea_kg_ha": round(urea_rec * 0.25, 1),
            "dap_kg_ha": 0.0,
            "mop_kg_ha": 0.0,
            "timing": "21–30 days after sowing during active moisture.",
        },
        {
            "stage": "Second Top-Dressing (Panicle / Flowering Stage)",
            "urea_kg_ha": round(urea_rec - round(urea_rec * 0.50, 1) - round(urea_rec * 0.25, 1), 1),
            "dap_kg_ha": 0.0,
            "mop_kg_ha": 0.0,
            "timing": "45–60 days after sowing to minimize leaching loss.",
        },
    ]

    return {
        "overall_shi": overall_shi,
        "rating": rating,
        "rating_color": rating_color,
        "shi_methodology": {
            "method": "rule_based_weighted_index",
            "is_ml_prediction": False,
            "weights": {"ph": 0.20, "nitrogen": 0.20, "phosphorus": 0.20, "potassium": 0.15, "organic_matter": 0.15, "moisture": 0.10},
            "units": {"nitrogen": "mg/kg", "phosphorus": "mg/kg", "potassium": "mg/kg", "ph": "0-14", "organic_matter": "%", "moisture": "%"},
        },
        "parameters": {
            "ph": {
                "value": ph,
                "status": ph_status,
                "level": ph_level,
                "score": round(ph_score, 1),
                "advice": ph_advice,
            },
            "nitrogen": {
                "value": nitrogen,
                "status": n_status,
                "level": n_level,
                "score": round(n_score, 1),
                "advice": n_advice,
            },
            "phosphorus": {
                "value": phosphorus,
                "status": p_status,
                "level": p_level,
                "score": round(p_score, 1),
                "advice": p_advice,
            },
            "potassium": {
                "value": potassium,
                "status": k_status,
                "level": k_level,
                "score": round(k_score, 1),
                "advice": k_advice,
            },
            "organic_matter": {
                "value": organic_matter,
                "status": om_status,
                "level": om_level,
                "score": round(om_score, 1),
                "advice": om_advice,
            },
            "moisture": {
                "value": moisture,
                "status": m_status,
                "level": m_level,
                "score": round(m_score, 1),
                "advice": m_advice,
            },
        },
        "crops": crop_evaluations,
        "fertilizer_recommendations": {
            "method": "rule_based_balance_heuristic",
            "units": "kg/ha product (from mg/kg soil deficit; DAP 18% N credited toward Urea)",
            "nitrogen_deficit_mg_kg": n_deficit,
            "phosphorus_deficit_mg_kg": p_deficit,
            "potassium_deficit_mg_kg": k_deficit,
            "dap_nitrogen_credit_kg_ha": dap_n_credit,
            "recommended_urea_kg_ha": urea_rec,
            "recommended_dap_kg_ha": dap_rec,
            "recommended_mop_kg_ha": mop_rec,
            "cautions": cautions,
            "application_schedule": application_schedule,
        },
    }
