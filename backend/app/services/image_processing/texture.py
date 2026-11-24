"""Soil Computer Vision & Texture Analysis Module.

Extracts color metrics, tone, organic matter indicators, sharpness,
and surface roughness to estimate soil physical characteristics.
"""

from pathlib import Path
from typing import Any
import cv2
import numpy as np
from PIL import Image


def analyze_soil_visuals(image_path: str | Path) -> dict[str, Any]:
    """Analyze a stored soil image to compute visual color, tone, and texture indicators."""
    path = Path(image_path)
    if not path.is_file():
        raise FileNotFoundError(f"Image not found at {path}")

    # Read image via OpenCV
    img_bgr = cv2.imread(str(path))
    if img_bgr is None:
        raise ValueError("Could not decode image for visual analysis.")

    img_rgb = cv2.cvtColor(img_bgr, cv2.COLOR_BGR2RGB)
    img_hsv = cv2.cvtColor(img_bgr, cv2.COLOR_BGR2HSV)
    img_gray = cv2.cvtColor(img_bgr, cv2.COLOR_BGR2GRAY)

    h, w = img_rgb.shape[:2]

    # Mean RGB
    mean_r = float(np.mean(img_rgb[:, :, 0]))
    mean_g = float(np.mean(img_rgb[:, :, 1]))
    mean_b = float(np.mean(img_rgb[:, :, 2]))

    # Dominant color hex
    hex_color = f"#{int(mean_r):02x}{int(mean_g):02x}{int(mean_b):02x}"

    # Mean HSV
    mean_h = float(np.mean(img_hsv[:, :, 0])) * 2  # Convert 0-180 to 0-360 deg
    mean_s = float(np.mean(img_hsv[:, :, 1])) / 255.0 * 100  # Percentage
    mean_v = float(np.mean(img_hsv[:, :, 2])) / 255.0 * 100  # Percentage

    # Darkness index (higher = darker soil = often higher organic matter / humus)
    darkness_index = round(100.0 - mean_v, 1)

    # Redness / Iron index
    rg_sum = mean_r + mean_g + 1e-5
    redness_index = round(float((mean_r - mean_g) / rg_sum) * 100, 1)

    # Texture & Edge analysis
    # Laplacian variance for sharpness/surface detail
    laplacian_var = float(cv2.Laplacian(img_gray, cv2.CV_64F).var())
    sharpness_score = round(min(100.0, laplacian_var / 5.0), 1)

    # Canny edge density to measure roughness/granularity
    edges = cv2.Canny(img_gray, 50, 150)
    edge_density = float(np.count_nonzero(edges)) / float(h * w) * 100.0

    # Estimated Soil Physical Texture Class based on color & roughness
    if darkness_index > 65:
        texture_class = "Dark Humic / Organic Loam"
        texture_desc = "High organic content indication with deep brown/black tone and high moisture retention."
    elif redness_index > 15:
        texture_class = "Red Lateritic / Ferruginous Clay"
        texture_desc = "Iron-rich oxide profile typical of tropical and subtropical red soils."
    elif edge_density > 8.5:
        texture_class = "Coarse Sandy Loam"
        texture_desc = "Noticeable particulate roughness with high drainage and moderate aeration."
    elif edge_density < 3.0:
        texture_class = "Fine Clay / Silt Loam"
        texture_desc = "Smooth, dense fine-particle matrix with high nutrient holding capacity."
    else:
        texture_class = "Medium Agricultural Loam"
        texture_desc = "Balanced proportion of sand, silt, and clay particles ideal for most cultivation."

    # Illumination uniformity check
    quad_h, quad_w = h // 2, w // 2
    quad_means = [
        float(np.mean(img_gray[0:quad_h, 0:quad_w])),
        float(np.mean(img_gray[0:quad_h, quad_w:])),
        float(np.mean(img_gray[quad_h:, 0:quad_w])),
        float(np.mean(img_gray[quad_h:, quad_w:])),
    ]
    illumination_spread = max(quad_means) - min(quad_means)
    illumination_status = "Uniform" if illumination_spread < 25 else "Uneven lighting detected"

    return {
        "width": w,
        "height": h,
        "dominant_color_hex": hex_color,
        "mean_rgb": {"r": round(mean_r, 1), "g": round(mean_g, 1), "b": round(mean_b, 1)},
        "hsv": {
            "hue_degrees": round(mean_h, 1),
            "saturation_pct": round(mean_s, 1),
            "value_brightness_pct": round(mean_v, 1),
        },
        "soil_tone": {
            "darkness_index": darkness_index,
            "organic_matter_visual_indicator": "High" if darkness_index > 60 else "Moderate" if darkness_index > 40 else "Light / Sandy",
            "redness_index": redness_index,
        },
        "texture": {
            "estimated_class": texture_class,
            "description": texture_desc,
            "edge_density_pct": round(edge_density, 2),
            "sharpness_score": sharpness_score,
            "illumination": illumination_status,
        },
    }
