from __future__ import annotations

from datetime import datetime

from sqlalchemy import DateTime, Float, ForeignKey, Integer, String, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from backend.app.core.database import Base


class SoilField(Base):
    """Structured farm & field parcel entity linked optionally to soil records."""

    __tablename__ = "soil_fields"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    field_code: Mapped[str] = mapped_column(String(80), unique=True, nullable=False, index=True)
    farm_name: Mapped[str | None] = mapped_column(String(255), nullable=True)
    field_name: Mapped[str] = mapped_column(String(255), nullable=False)
    location: Mapped[str | None] = mapped_column(String(255), nullable=True)
    area_value: Mapped[float | None] = mapped_column(Float, nullable=True)
    area_unit: Mapped[str | None] = mapped_column(String(32), nullable=True, default="acres")
    current_crop: Mapped[str | None] = mapped_column(String(120), nullable=True)
    last_sampled_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    owner_id: Mapped[int | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"),
        index=True,
        nullable=True,
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        onupdate=func.now(),
        nullable=False,
    )

    soil_records: Mapped[list["SoilRecord"]] = relationship(
        back_populates="field_entity",
        passive_deletes=True,
    )
