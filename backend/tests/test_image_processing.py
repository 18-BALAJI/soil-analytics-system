from io import BytesIO

from PIL import Image

from backend.app.services.image_processing import (
    augment_training_image,
    preprocess_soil_image,
    validate_soil_image,
)


def make_jpeg_bytes():
    image = Image.new("RGB", (640, 480), (120, 90, 60))
    buffer = BytesIO()
    image.save(buffer, format="JPEG")
    return buffer.getvalue()


def make_png_bytes():
    image = Image.new("RGB", (320, 240), (80, 130, 70))
    buffer = BytesIO()
    image.save(buffer, format="PNG")
    return buffer.getvalue()


def test_validate_and_preprocess_jpeg(tmp_path):
    content = make_jpeg_bytes()
    image, image_format = validate_soil_image(content, 10 * 1024 * 1024)
    assert image_format == "JPEG"

    output = tmp_path / "processed.png"
    result = preprocess_soil_image(image, output)
    assert output.exists()
    assert result["width"] == 224
    assert result["height"] == 224


def test_corrupted_image_is_rejected():
    try:
        validate_soil_image(b"not-an-image", 10 * 1024 * 1024)
        assert False, "Corrupted image should be rejected"
    except ValueError:
        pass


def test_training_augmentation_is_deterministic():
    image = Image.new("RGB", (300, 200), (100, 150, 80))
    first = augment_training_image(image, seed=42)
    second = augment_training_image(image, seed=42)
    assert first.size == (300, 200)
    assert list(first.getdata()) == list(second.getdata())


def test_validate_png(tmp_path):
    content = make_png_bytes()
    image, image_format = validate_soil_image(content, 10 * 1024 * 1024)
    assert image_format == "PNG"

    output = tmp_path / "png_processed.png"
    result = preprocess_soil_image(image, output)
    assert output.exists()
    assert result["processing_status"] == "processed"
