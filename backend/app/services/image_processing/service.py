import io
import random
from pathlib import Path

import cv2
import numpy as np
from PIL import Image, ImageOps


MIN_DIMENSION = 32
MAX_DIMENSION = 10000
MODEL_SIZE = (224, 224)


def validate_soil_image(
    content: bytes,
    max_size_bytes: int,
) -> tuple[Image.Image, str]:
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


def preprocess_soil_image(
    image: Image.Image,
    output_path: str | Path,
    model_size: tuple[int, int] = MODEL_SIZE,
) -> dict:
    output_path = Path(output_path)
    output_path.parent.mkdir(parents=True, exist_ok=True)

    resized = ImageOps.contain(image, model_size, method=Image.Resampling.LANCZOS)
    canvas = Image.new("RGB", model_size, (255, 255, 255))
    canvas.paste(resized, ((model_size[0] - resized.width) // 2,
                           (model_size[1] - resized.height) // 2))

    # Mild gray-world correction; it does not deliberately alter soil color.
    array = cv2.cvtColor(np.array(canvas), cv2.COLOR_RGB2BGR)
    result = cv2.cvtColor(array, cv2.COLOR_BGR2RGB)
    mean = result.reshape(-1, 3).mean(axis=0)
    target = float(mean.mean())
    if np.all(mean > 0):
        gains = np.clip(target / mean, 0.85, 1.15)
        corrected = np.clip(result * gains, 0, 255).astype(np.uint8)
    else:
        corrected = result

    Image.fromarray(corrected).save(output_path, format="PNG")
    return {
        "width": model_size[0],
        "height": model_size[1],
        "processing_status": "processed",
        "segmentation_status": "preserved_original",
    }


def augment_training_image(
    image: Image.Image,
    seed: int | None = None,
) -> Image.Image:
    rng = random.Random(seed)
    augmented = ImageOps.exif_transpose(image).convert("RGB")

    if rng.random() < 0.5:
        augmented = ImageOps.mirror(augmented)

    angle = rng.uniform(-12, 12)
    augmented = augmented.rotate(angle, resample=Image.Resampling.BICUBIC, expand=False)

    width, height = augmented.size
    scale = rng.uniform(0.92, 1.08)
    dx = rng.uniform(-8, 8)
    dy = rng.uniform(-8, 8)
    matrix = (scale, 0, (1 - scale) * width / 2 + dx,
              0, scale, (1 - scale) * height / 2 + dy)
    augmented = augmented.transform(
        (width, height),
        Image.Transform.AFFINE,
        matrix,
        resample=Image.Resampling.BICUBIC,
        fillcolor=(255, 255, 255),
    )

    factor = rng.uniform(0.85, 1.15)
    augmented = Image.eval(augmented, lambda value: max(0, min(255, int(value * factor))))
    return augmented
