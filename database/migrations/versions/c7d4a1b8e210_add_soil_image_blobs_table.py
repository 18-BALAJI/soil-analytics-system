"""Add persistent soil_image_blobs table for ephemeral cloud container restarts.

Revision ID: c7d4a1b8e210
Revises: b4e8c2d91f30
Create Date: 2026-12-23
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "c7d4a1b8e210"
down_revision: Union[str, Sequence[str], None] = "b4e8c2d91f30"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "soil_image_blobs",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column(
            "image_id",
            sa.Integer(),
            sa.ForeignKey("soil_images.image_id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("variant", sa.String(length=32), nullable=False),
        sa.Column("content_type", sa.String(length=64), nullable=False),
        sa.Column("data", sa.LargeBinary(), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.UniqueConstraint(
            "image_id",
            "variant",
            name="uq_soil_image_blobs_image_variant",
        ),
    )
    op.create_index("ix_soil_image_blobs_image_id", "soil_image_blobs", ["image_id"])


def downgrade() -> None:
    op.drop_index("ix_soil_image_blobs_image_id", table_name="soil_image_blobs")
    op.drop_table("soil_image_blobs")
