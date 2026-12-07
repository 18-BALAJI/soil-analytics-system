from io import BytesIO

import numpy as np
from PIL import Image, ImageDraw

from backend.app.services.image_processing import (
    augment_training_image,
    color_correct_soil_image,
    preprocess_soil_image,
    segment_soil_foreground,
    validate_soil_image,
)


def make_jpeg_bytes(size=(640, 480), color=(120, 90, 60)):
    image = Image.new("RGB", size, color)
    buffer = BytesIO()
    image.save(buffer, format="JPEG")
    return buffer.getvalue()


def make_png_bytes():
    image = Image.new("RGB", (320, 240), (80, 130, 70))
    buffer = BytesIO()
    image.save(buffer, format="PNG")
    return buffer.getvalue()


def make_textured_soil_image():
    """Create a synthetic image with distinct foreground soil patch and pale background."""
    rng = np.random.default_rng(7)
    arr = np.full((240, 240, 3), 240, dtype=np.uint8)
    # Dark brown soil clod in center with texture
    soil_patch = rng.integers(55, 115, size=(120, 120, 3), dtype=np.uint8)
    soil_patch[:, :, 0] = np.clip(soil_patch[:, :, 0] + 30, 0, 255)
    soil_patch[:, :, 2] = np.clip(soil_patch[:, :, 2] - 25, 0, 255)
    arr[60:180, 60:180] = soil_patch
    img = Image.fromarray(arr)
    draw = ImageDraw.Draw(img)
    draw.ellipse((65, 65, 175, 175), outline=(65, 45, 30), width=3)
    return img


def test_validate_and_preprocess_jpeg(tmp_path):
    content = make_jpeg_bytes()
    image, image_format = validate_soil_image(content, 10 * 1024 * 1024)
    assert image_format == "JPEG"

    output = tmp_path / "processed.png"
    corrected = tmp_path / "corrected.png"
    segmented = tmp_path / "segmented.png"
    mask = tmp_path / "mask.png"

    result = preprocess_soil_image(
        image,
        output,
        corrected_path=corrected,
        segmented_path=segmented,
        mask_path=mask,
    )
    assert output.exists()
    assert corrected.exists()
    assert segmented.exists()
    assert mask.exists()
    assert result["width"] == 224
    assert result["height"] == 224
    assert result["segmentation_reliable"] is False
    assert result["processing_status"] == "processed_fallback"


def test_grabcut_segmentation_on_foreground_sample(tmp_path):
    soil_img = make_textured_soil_image()
    corrected, color_meta = color_correct_soil_image(soil_img, apply_lab_normalization=True)
    assert color_meta["white_balance"] == "gray_world"
    assert color_meta["lab_normalization"] is True

    segmented, mask, seg_meta = segment_soil_foreground(corrected)
    assert segmented.size == (224, 224)
    assert mask.size == (224, 224)
    assert seg_meta["segmentation_status"] == "grabcut_segmented"
    assert seg_meta["segmentation_reliable"] is True
    assert 0.08 <= seg_meta["foreground_ratio"] <= 0.95


def test_corrupted_image_is_rejected():
    try:
        validate_soil_image(b"not-an-image", 10 * 1024 * 1024)
        assert False, "Corrupted image should be rejected"
    except ValueError:
        pass


def test_training_augmentation_is_deterministic_and_split_safe():
    image = make_textured_soil_image()
    original_bytes = image.tobytes()

    first = augment_training_image(image, seed=42, is_training=True)
    second = augment_training_image(image, seed=42, is_training=True)
    val_image = augment_training_image(image, seed=42, is_training=False)

    assert first.size == image.size
    assert first.tobytes() == second.tobytes()
    assert val_image.tobytes() == original_bytes
    assert image.tobytes() == original_bytes


def test_validate_png(tmp_path):
    content = make_png_bytes()
    image, image_format = validate_soil_image(content, 10 * 1024 * 1024)
    assert image_format == "PNG"

    output = tmp_path / "png_processed.png"
    result = preprocess_soil_image(image, output)
    assert output.exists()
    assert result["processing_status"] in {"processed", "processed_fallback"}
