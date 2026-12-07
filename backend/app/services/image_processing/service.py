"""Soil Image Validation, Color Correction, GrabCut Segmentation, and Augmentation.

Provides modular OpenCV and Pillow pipelines that:
1. Validate uploaded soil images without altering original files.
2. Perform RGB/BGR-safe gray-world white balance, controlled brightness/contrast
   adjustment, and optional LAB illumination normalization.
3. Segment soil foreground via OpenCV GrabCut with morphological noise removal
   and automatic fallback to the corrected image if segmentation is unreliable.
4. Apply reproducible, feature-preserving augmentations strictly for training splits.
"""

import io
import random
from pathlib import Path
from typing import Any

import cv2
import numpy as np
from PIL import Image, ImageEnhance, ImageOps


MIN_DIMENSION = 32
MAX_DIMENSION = 10000
MODEL_SIZE = (224, 224)


def validate_soil_image(
    content: bytes,
    max_size_bytes: int,
) -> tuple[Image.Image, str]:
    """Validate image payload size, format (JPEG/PNG), and pixel dimensions."""
    if len(content) > max_size_bytes:
        raise ValueError("Image exceeds the configured upload size limit.")

    try:
        image = Image.open(io.BytesIO(content))
        image.verify()
    except Exception as exc:
        raise ValueError("The uploaded file is not a valid JPEG or PNG image.") from exc

    image_format = image.format
    if image_format not in {"JPEG", "PNG"}:
        raise ValueError("Only JPEG and PNG images are supported.")

    image = Image.open(io.BytesIO(content))
    image_format = "JPEG" if image.format == "JPEG" else "PNG"
    width, height = image.size
    if width < MIN_DIMENSION or height < MIN_DIMENSION:
        raise ValueError("Image dimensions are too small.")
    if width > MAX_DIMENSION or height > MAX_DIMENSION:
        raise ValueError("Image dimensions are too large.")

    return ImageOps.exif_transpose(image).convert("RGB"), image_format


def color_correct_soil_image(
    image: Image.Image,
    model_size: tuple[int, int] = MODEL_SIZE,
    apply_lab_normalization: bool = True,
) -> tuple[Image.Image, dict[str, Any]]:
    """Apply gray-world white balance, controlled contrast/brightness, and optional LAB normalization.

    Preserves natural soil hue and color cues while reducing lighting bias.
    """
    resized = ImageOps.contain(image, model_size, method=Image.Resampling.LANCZOS)
    canvas = Image.new("RGB", model_size, (255, 255, 255))
    canvas.paste(
        resized,
        (
            (model_size[0] - resized.width) // 2,
            (model_size[1] - resized.height) // 2,
        ),
    )

    rgb = np.array(canvas, dtype=np.uint8)
    bgr = cv2.cvtColor(rgb, cv2.COLOR_RGB2BGR)

    # 1. Gray-world white balance on BGR channels with tight gain bounds [0.85, 1.15]
    bgr_float = bgr.astype(np.float32)
    channel_means = bgr_float.reshape(-1, 3).mean(axis=0)
    gray_target = float(channel_means.mean())
    gains = np.ones(3, dtype=np.float32)
    if np.all(channel_means > 1.0):
        gains = np.clip(gray_target / channel_means, 0.85, 1.15)
        bgr_float = np.clip(bgr_float * gains, 0, 255)

    balanced_bgr = bgr_float.astype(np.uint8)

    # 2. Optional LAB-based illumination normalization (L-channel only, blended gently)
    lab_applied = False
    if apply_lab_normalization:
        lab = cv2.cvtColor(balanced_bgr, cv2.COLOR_BGR2LAB)
        l_chan, a_chan, b_chan = cv2.split(lab)
        clahe = cv2.createCLAHE(clipLimit=1.5, tileGridSize=(8, 8))
        l_clahe = clahe.apply(l_chan)
        # Blend 45% CLAHE + 55% original L so shadows lift gently without washing out texture
        l_norm = cv2.addWeighted(l_chan, 0.55, l_clahe, 0.45, 0)
        lab_merged = cv2.merge((l_norm, a_chan, b_chan))
        balanced_bgr = cv2.cvtColor(lab_merged, cv2.COLOR_LAB2BGR)
        lab_applied = True

    # 3. Controlled brightness/contrast adjustment using subtle 2%-98% percentile check
    # Avoids distorting uniform synthetic/plain samples or crushing soil darkness
    hsv = cv2.cvtColor(balanced_bgr, cv2.COLOR_BGR2HSV)
    v_chan = hsv[:, :, 2].astype(np.float32)
    v_std = float(np.std(v_chan))
    contrast_alpha = 1.0
    brightness_beta = 0.0
    if v_std > 8.0:
        p2, p98 = np.percentile(v_chan, (2, 98))
        if p98 - p2 > 20.0:
            # Gentle stretch (only 25% towards full range to preserve natural soil darkness/lightness)
            target_alpha = min(1.18, max(0.92, 220.0 / float(p98 - p2)))
            contrast_alpha = 0.75 + 0.25 * target_alpha
            mean_v = float(np.mean(v_chan))
            if mean_v < 70.0:
                brightness_beta = min(12.0, (70.0 - mean_v) * 0.25)
            elif mean_v > 200.0:
                brightness_beta = max(-12.0, (200.0 - mean_v) * 0.25)
            balanced_bgr = cv2.convertScaleAbs(
                balanced_bgr, alpha=contrast_alpha, beta=brightness_beta
            )

    corrected_rgb = cv2.cvtColor(balanced_bgr, cv2.COLOR_BGR2RGB)
    corrected_pil = Image.fromarray(corrected_rgb)
    metadata = {
        "white_balance": "gray_world",
        "gains_bgr": [round(float(g), 3) for g in gains],
        "lab_normalization": lab_applied,
        "contrast_alpha": round(float(contrast_alpha), 3),
        "brightness_beta": round(float(brightness_beta), 2),
    }
    return corrected_pil, metadata


def segment_soil_foreground(
    corrected_image: Image.Image,
) -> tuple[Image.Image, Image.Image, dict[str, Any]]:
    """Segment soil foreground from background using OpenCV GrabCut + morphology.

    Detects unreliable segmentation (too small, too full, or uniform image) and
    falls back safely to the corrected image.

    Returns:
        (segmented_pil, mask_pil, segmentation_metadata)
    """
    rgb = np.array(corrected_image.convert("RGB"), dtype=np.uint8)
    bgr = cv2.cvtColor(rgb, cv2.COLOR_RGB2BGR)
    h, w = bgr.shape[:2]

    # Pre-check: uniform or extremely low-contrast images cannot be meaningfully GrabCut-segmented
    gray = cv2.cvtColor(bgr, cv2.COLOR_BGR2GRAY)
    if float(np.std(gray)) < 5.0 or h < 16 or w < 16:
        full_mask = np.full((h, w), 255, dtype=np.uint8)
        return (
            corrected_image.copy(),
            Image.fromarray(full_mask, mode="L"),
            {
                "segmentation_status": "fallback_uniform_image",
                "segmentation_reliable": False,
                "foreground_ratio": 1.0,
            },
        )

    mask = np.zeros((h, w), np.uint8)
    bgd_model = np.zeros((1, 65), np.float64)
    fgd_model = np.zeros((1, 65), np.float64)

    # Centered rectangular ROI covering inner 76% of the frame
    margin_x = max(2, int(w * 0.12))
    margin_y = max(2, int(h * 0.12))
    rect = (margin_x, margin_y, max(4, w - 2 * margin_x), max(4, h - 2 * margin_y))

    try:
        cv2.grabCut(bgr, mask, rect, bgd_model, fgd_model, 4, cv2.GC_INIT_WITH_RECT)
    except cv2.error:
        full_mask = np.full((h, w), 255, dtype=np.uint8)
        return (
            corrected_image.copy(),
            Image.fromarray(full_mask, mode="L"),
            {
                "segmentation_status": "fallback_grabcut_error",
                "segmentation_reliable": False,
                "foreground_ratio": 1.0,
            },
        )

    # Foreground pixels: GC_FGD (1) or GC_PR_FGD (3)
    binary_mask = np.where(
        (mask == cv2.GC_FGD) | (mask == cv2.GC_PR_FGD), 255, 0
    ).astype(np.uint8)

    # Morphological noise removal (close small holes, open isolated specks)
    kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5))
    binary_mask = cv2.morphologyEx(binary_mask, cv2.MORPH_CLOSE, kernel, iterations=2)
    binary_mask = cv2.morphologyEx(binary_mask, cv2.MORPH_OPEN, kernel, iterations=1)

    fg_ratio = float(np.count_nonzero(binary_mask)) / float(h * w)

    # Reliability check: foreground must occupy a plausible portion (8% .. 95%)
    if fg_ratio < 0.08 or fg_ratio > 0.95:
        full_mask = np.full((h, w), 255, dtype=np.uint8)
        return (
            corrected_image.copy(),
            Image.fromarray(full_mask, mode="L"),
            {
                "segmentation_status": "fallback_unreliable_mask",
                "segmentation_reliable": False,
                "foreground_ratio": round(fg_ratio, 4),
            },
        )

    # Apply mask against a clean white background (255, 255, 255)
    mask_3ch = binary_mask[:, :, None] == 255
    white_bg = np.full_like(rgb, 255, dtype=np.uint8)
    segmented_rgb = np.where(mask_3ch, rgb, white_bg)

    return (
        Image.fromarray(segmented_rgb),
        Image.fromarray(binary_mask, mode="L"),
        {
            "segmentation_status": "grabcut_segmented",
            "segmentation_reliable": True,
            "foreground_ratio": round(fg_ratio, 4),
        },
    )


def preprocess_soil_image(
    image: Image.Image,
    output_path: str | Path,
    model_size: tuple[int, int] = MODEL_SIZE,
    corrected_path: str | Path | None = None,
    segmented_path: str | Path | None = None,
    mask_path: str | Path | None = None,
    apply_lab_normalization: bool = True,
) -> dict[str, Any]:
    """Run color correction and GrabCut segmentation, preserving separate outputs.

    Writes the primary processed CNN image to `output_path` for backward
    compatibility, plus separate corrected, segmented, and foreground mask files
    when their paths are provided.
    """
    output_path = Path(output_path)
    output_path.parent.mkdir(parents=True, exist_ok=True)

    corrected_img, color_meta = color_correct_soil_image(
        image,
        model_size=model_size,
        apply_lab_normalization=apply_lab_normalization,
    )
    segmented_img, mask_img, seg_meta = segment_soil_foreground(corrected_img)

    # Save color-corrected image to primary processed output path
    corrected_img.save(output_path, format="PNG")

    if corrected_path is not None:
        c_path = Path(corrected_path)
        c_path.parent.mkdir(parents=True, exist_ok=True)
        corrected_img.save(c_path, format="PNG")

    if segmented_path is not None:
        s_path = Path(segmented_path)
        s_path.parent.mkdir(parents=True, exist_ok=True)
        segmented_img.save(s_path, format="PNG")

    if mask_path is not None:
        m_path = Path(mask_path)
        m_path.parent.mkdir(parents=True, exist_ok=True)
        mask_img.save(m_path, format="PNG")

    return {
        "width": model_size[0],
        "height": model_size[1],
        "processing_status": (
            "processed"
            if seg_meta["segmentation_reliable"]
            else "processed_fallback"
        ),
        "segmentation_status": seg_meta["segmentation_status"],
        "segmentation_reliable": seg_meta["segmentation_reliable"],
        "foreground_ratio": seg_meta["foreground_ratio"],
        "color_correction": color_meta,
    }


def augment_training_image(
    image: Image.Image,
    seed: int | None = None,
    is_training: bool = True,
) -> Image.Image:
    """Apply reproducible, feature-preserving augmentations for training images only.

    Validation and test splits (`is_training=False`) are returned un-augmented.
    Never modifies the source image in place.
    """
    base = ImageOps.exif_transpose(image).convert("RGB")
    if not is_training:
        return base

    rng = random.Random(seed)
    np_rng = np.random.default_rng(seed)
    augmented = base.copy()

    # 1. Controlled horizontal and vertical flips
    if rng.random() < 0.5:
        augmented = ImageOps.mirror(augmented)
    if rng.random() < 0.3:
        augmented = ImageOps.flip(augmented)

    # 2. Small-angle rotation (-15 to +15 degrees)
    angle = rng.uniform(-15.0, 15.0)
    augmented = augmented.rotate(
        angle,
        resample=Image.Resampling.BICUBIC,
        expand=False,
        fillcolor=(255, 255, 255),
    )

    # 3. Random crop & scale back to original dimensions (88% - 100%)
    width, height = augmented.size
    crop_scale = rng.uniform(0.88, 1.0)
    crop_w = max(16, int(width * crop_scale))
    crop_h = max(16, int(height * crop_scale))
    if crop_w < width or crop_h < height:
        left = rng.randint(0, max(0, width - crop_w))
        top = rng.randint(0, max(0, height - crop_h))
        augmented = augmented.crop((left, top, left + crop_w, top + crop_h))
        augmented = augmented.resize((width, height), resample=Image.Resampling.BICUBIC)

    # 4. Mild brightness, contrast, and limited saturation adjustments
    brightness_factor = rng.uniform(0.88, 1.12)
    contrast_factor = rng.uniform(0.90, 1.12)
    saturation_factor = rng.uniform(0.90, 1.10)

    augmented = ImageEnhance.Brightness(augmented).enhance(brightness_factor)
    augmented = ImageEnhance.Contrast(augmented).enhance(contrast_factor)
    augmented = ImageEnhance.Color(augmented).enhance(saturation_factor)

    # 5. Small controlled Gaussian sensor noise (sigma in [0.0, 4.5])
    sigma = rng.uniform(0.0, 4.5)
    if sigma > 0.5:
        arr = np.array(augmented, dtype=np.float32)
        noise = np_rng.normal(0.0, sigma, size=arr.shape).astype(np.float32)
        arr = np.clip(arr + noise, 0, 255).astype(np.uint8)
        augmented = Image.fromarray(arr)

    return augmented
