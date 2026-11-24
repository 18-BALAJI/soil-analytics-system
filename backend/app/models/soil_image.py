
from datetime import datetime

from sqlalchemy import Integer, String, Text, DateTime
from sqlalchemy.orm import Mapped, mapped_column

from backend.app.core.database import Base


class SoilImage(Base):
    __tablename__ = "soil_images"

    image_id: Mapped[int] = mapped_column(
        Integer,
        primary_key=True,
        autoincrement=True,
    )

    soil_id: Mapped[int | None] = mapped_column(
        Integer,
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

    uploaded_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=False),
        nullable=True,
    )
