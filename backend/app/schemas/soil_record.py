
from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field, computed_field, field_validator


class SoilRecordCreate(BaseModel):
    sample_code: str = Field(min_length=2, max_length=100)
    farm_field: str | None = Field(default=None, max_length=255)
    field_id: int | None = Field(default=None, ge=1)

    nitrogen: float = Field(ge=0, le=2000)
    phosphorus: float = Field(ge=0, le=2000)
    potassium: float = Field(ge=0, le=2000)

    ph: float = Field(ge=0, le=14)
    organic_matter: float = Field(ge=0, le=100)
    moisture: float = Field(ge=0, le=100)

    @field_validator("sample_code", mode="before")
    @classmethod
    def normalize_sample_code(cls, value: str) -> str:
        if isinstance(value, str):
            return value.strip().upper()
        return value


class SoilRecordUpdate(BaseModel):
    sample_code: str | None = Field(default=None, min_length=2, max_length=100)
    farm_field: str | None = Field(default=None, max_length=255)
    field_id: int | None = Field(default=None, ge=1)
    nitrogen: float | None = Field(default=None, ge=0, le=2000)
    phosphorus: float | None = Field(default=None, ge=0, le=2000)
    potassium: float | None = Field(default=None, ge=0, le=2000)

    ph: float | None = Field(default=None, ge=0, le=14)
    organic_matter: float | None = Field(default=None, ge=0, le=100)
    moisture: float | None = Field(default=None, ge=0, le=100)

    @field_validator("sample_code", mode="before")
    @classmethod
    def normalize_sample_code(cls, value: str | None) -> str | None:
        if isinstance(value, str):
            return value.strip().upper()
        return value


class SoilRecordResponse(BaseModel):
    id: int
    sample_code: str
    farm_field: str | None = None
    field_id: int | None = None

    nitrogen: float
    phosphorus: float
    potassium: float

    ph: float
    organic_matter: float
    moisture: float

    created_at: datetime

    model_config = ConfigDict(from_attributes=True)

    @computed_field
    @property
    def warnings(self) -> list[str]:
        warnings = []
        if self.organic_matter == 0:
            warnings.append("Organic matter is 0%; please verify the laboratory result.")
        if self.phosphorus > 500:
            warnings.append("Phosphorus is unusually high; verify the unit and laboratory result.")
        if max(self.nitrogen, self.phosphorus, self.potassium) > 1000:
            warnings.append("One or more nutrient values are unusually high; verify units and results.")
        return warnings
