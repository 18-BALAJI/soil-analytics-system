
from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field


class SoilRecordCreate(BaseModel):
    sample_code: str = Field(min_length=2, max_length=100)

    nitrogen: float = Field(ge=0)
    phosphorus: float = Field(ge=0)
    potassium: float = Field(ge=0)

    ph: float = Field(ge=0, le=14)
    organic_matter: float = Field(ge=0)
    moisture: float = Field(ge=0, le=100)


class SoilRecordUpdate(BaseModel):
    nitrogen: float | None = Field(default=None, ge=0)
    phosphorus: float | None = Field(default=None, ge=0)
    potassium: float | None = Field(default=None, ge=0)

    ph: float | None = Field(default=None, ge=0, le=14)
    organic_matter: float | None = Field(default=None, ge=0)
    moisture: float | None = Field(default=None, ge=0, le=100)


class SoilRecordResponse(BaseModel):
    id: int
    sample_code: str

    nitrogen: float
    phosphorus: float
    potassium: float

    ph: float
    organic_matter: float
    moisture: float

    created_at: datetime

    model_config = ConfigDict(from_attributes=True)
