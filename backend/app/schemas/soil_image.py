from datetime import datetime

from pydantic import BaseModel, ConfigDict


class SoilImageResponse(BaseModel):
    image_id: int
    soil_id: int | None = None
    original_filename: str | None = None
    filename: str
    image_path: str
    processed_image_path: str | None = None
    width: int | None = None
    height: int | None = None
    processing_status: str | None = None
    uploaded_at: datetime

    model_config = ConfigDict(from_attributes=True)
