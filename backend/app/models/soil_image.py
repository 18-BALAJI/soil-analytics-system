
from datetime import datetime

from sqlalchemy import DateTime, ForeignKey, Integer, String, Text, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from backend.app.core.database import Base


class SoilImage(Base):
    __tablename__ = "soil_images"

    image_id: Mapped[int] = mapped_column(
        Integer,
        primary_key=True,
        autoincrement=True,
    )

    soil_id: Mapped[int | None] = mapped_column(
        ForeignKey("soil_records.id", ondelete="SET NULL"),
        nullable=True,
    )

    soil_record: Mapped["SoilRecord | None"] = relationship(
        back_populates="soil_images",
    )
    owner_id: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), index=True)

    original_filename: Mapped[str | None] = mapped_column(
        String(255),
        nullable=True,
    )

    image_name: Mapped[str] = mapped_column(
        String(255),
        unique=True,
        nullable=False,
    )

    image_path: Mapped[str] = mapped_column(
        Text,
        nullable=False,
    )

    processed_image_path: Mapped[str | None] = mapped_column(
        Text,
        nullable=True,
    )

    width: Mapped[int | None] = mapped_column(Integer, nullable=True)
    height: Mapped[int | None] = mapped_column(Integer, nullable=True)
    processing_status: Mapped[str | None] = mapped_column(
        String(50),
        nullable=True,
    )

    uploaded_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )
