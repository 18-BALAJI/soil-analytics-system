import io
from PIL import Image
from backend.app.services.soil_advisory import evaluate_soil_health, CROP_DATABASE
from backend.app.services.image_processing import analyze_soil_visuals


def test_soil_health_optimal():
    result = evaluate_soil_health(
        nitrogen=140.0,
        phosphorus=45.0,
        potassium=120.0,
        ph=6.8,
        organic_matter=3.5,
        moisture=25.0,
    )
    assert result["overall_shi"] >= 90.0
    assert result["rating_color"] == "emerald"
    assert result["parameters"]["ph"]["status"] == "Optimal / Neutral"
    assert result["parameters"]["nitrogen"]["status"] == "Optimal"
    assert len(result["crops"]) == len(CROP_DATABASE)

    top_crop = result["crops"][0]
    assert top_crop["suitability_score"] >= 80.0
    assert top_crop["recommendation_category"] == "Highly Recommended"
    assert "parameter_scores" in top_crop
    assert "match_explanation" in top_crop
    assert "regional_seasonal_note" in top_crop
    assert result["shi_methodology"]["is_ml_prediction"] is False


def test_soil_health_acidic_deficient():
    result = evaluate_soil_health(
        nitrogen=30.0,
        phosphorus=10.0,
        potassium=25.0,
        ph=4.5,
        organic_matter=0.5,
        moisture=8.0,
    )
    assert result["overall_shi"] < 50.0
    assert result["parameters"]["ph"]["level"] == "critical"
    assert "lime" in result["parameters"]["ph"]["advice"].lower()
    assert result["parameters"]["nitrogen"]["status"] == "Severely Deficient"
    fert = result["fertilizer_recommendations"]
    assert fert["recommended_urea_kg_ha"] > 0
    assert fert["dap_nitrogen_credit_kg_ha"] > 0
    assert len(fert["cautions"]) >= 1


def test_soil_health_withholds_fertilizer_for_excessive_nutrients():
    result = evaluate_soil_health(
        nitrogen=240.0,
        phosphorus=140.0,
        potassium=300.0,
        ph=6.8,
        organic_matter=3.2,
        moisture=24.0,
    )
    fert = result["fertilizer_recommendations"]
    assert fert["recommended_urea_kg_ha"] == 0.0
    assert fert["recommended_dap_kg_ha"] == 0.0
    assert fert["recommended_mop_kg_ha"] == 0.0
    assert any("withhold" in c.lower() for c in fert["cautions"])


def test_visual_texture_analysis(tmp_path):
    test_img = tmp_path / "test_soil.png"
    # Create an artificial dark soil image
    img = Image.new("RGB", (100, 100), (95, 65, 45))
    img.save(test_img)

    analysis = analyze_soil_visuals(test_img)
    assert analysis["width"] == 100
    assert analysis["height"] == 100
    assert analysis["dominant_color_hex"].startswith("#")
    assert "texture" in analysis
    assert "soil_tone" in analysis
    assert analysis["texture"]["sharpness_score"] >= 0
