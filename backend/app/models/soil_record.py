
from datetime import datetime

from sqlalchemy import DateTime, Float, ForeignKey, Integer, String, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from backend.app.core.database import Base


class SoilRecord(Base):
    __tablename__ = "soil_records"

    id: Mapped[int] = mapped_column(
        Integer,
        primary_key=True,
        index=True,
    )

    sample_code: Mapped[str] = mapped_column(
        String(100),
        unique=True,
        nullable=False,
    )

    farm_field: Mapped[str | None] = mapped_column(
        String(255),
        nullable=True,
    )
    field_id: Mapped[int | None] = mapped_column(
        ForeignKey("soil_fields.id", ondelete="SET NULL"),
        index=True,
        nullable=True,
    )
    owner_id: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), index=True)

    nitrogen: Mapped[float] = mapped_column(Float, nullable=False)
    phosphorus: Mapped[float] = mapped_column(Float, nullable=False)
    potassium: Mapped[float] = mapped_column(Float, nullable=False)

    ph: Mapped[float] = mapped_column(Float, nullable=False)

    organic_matter: Mapped[float] = mapped_column(
        Float,
        nullable=False,
    )

    moisture: Mapped[float] = mapped_column(Float, nullable=False)

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )

    soil_images: Mapped[list["SoilImage"]] = relationship(
        back_populates="soil_record",
        passive_deletes=True,
    )
    field_entity: Mapped["SoilField | None"] = relationship(
        back_populates="soil_records",
    )
