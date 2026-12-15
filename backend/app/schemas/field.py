from __future__ import annotations

from datetime import datetime
from pydantic import BaseModel, ConfigDict, Field, field_validator


ALLOWED_AREA_UNITS = {"acres", "hectares", "sq_m"}


class SoilFieldCreate(BaseModel):
    field_code: str = Field(min_length=2, max_length=80)
    farm_name: str | None = Field(default=None, max_length=255)
    field_name: str = Field(min_length=2, max_length=255)
    location: str | None = Field(default=None, max_length=255)
    area_value: float | None = Field(default=None, gt=0, le=100000)
    area_unit: str | None = Field(default="acres", max_length=32)
    current_crop: str | None = Field(default=None, max_length=120)
    last_sampled_at: datetime | None = None

    @field_validator("field_code", mode="before")
    @classmethod
    def normalize_code(cls, value: str) -> str:
        return value.strip().upper() if isinstance(value, str) else value

    @field_validator("area_unit", mode="before")
    @classmethod
    def validate_area_unit(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip().lower()
        if cleaned not in ALLOWED_AREA_UNITS:
            raise ValueError(f"area_unit must be one of {sorted(ALLOWED_AREA_UNITS)}")
        return cleaned


class SoilFieldUpdate(BaseModel):
    farm_name: str | None = Field(default=None, max_length=255)
    field_name: str | None = Field(default=None, min_length=2, max_length=255)
    location: str | None = Field(default=None, max_length=255)
    area_value: float | None = Field(default=None, gt=0, le=100000)
    area_unit: str | None = Field(default=None, max_length=32)
    current_crop: str | None = Field(default=None, max_length=120)
    last_sampled_at: datetime | None = None

    @field_validator("area_unit", mode="before")
    @classmethod
    def validate_area_unit(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip().lower()
        if cleaned not in ALLOWED_AREA_UNITS:
            raise ValueError(f"area_unit must be one of {sorted(ALLOWED_AREA_UNITS)}")
        return cleaned


class SoilFieldResponse(BaseModel):
    id: int
    field_code: str
    farm_name: str | None = None
    field_name: str
    location: str | None = None
    area_value: float | None = None
    area_unit: str | None = None
    current_crop: str | None = None
    last_sampled_at: datetime | None = None
    owner_id: int | None = None
    created_at: datetime
    updated_at: datetime
    record_count: int = 0

    model_config = ConfigDict(from_attributes=True)
