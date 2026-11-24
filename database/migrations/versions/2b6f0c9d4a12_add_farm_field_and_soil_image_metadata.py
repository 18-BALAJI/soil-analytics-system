"""add farm field and soil image metadata

Revision ID: 2b6f0c9d4a12
Revises: 46d31ba978fb
Create Date: 2026-11-24

"""
from alembic import op
import sqlalchemy as sa
from sqlalchemy import inspect


revision = "2b6f0c9d4a12"
down_revision = "46d31ba978fb"
branch_labels = None
depends_on = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = inspect(bind)
    record_columns = {column["name"] for column in inspector.get_columns("soil_records")}
    if "farm_field" not in record_columns:
        op.add_column(
            "soil_records",
            sa.Column("farm_field", sa.String(length=255), nullable=True),
        )

    if "soil_images" not in inspector.get_table_names():
        op.create_table(
            "soil_images",
            sa.Column("image_id", sa.Integer(), primary_key=True, autoincrement=True),
            sa.Column("soil_id", sa.Integer(), nullable=True),
            sa.Column("image_name", sa.String(length=255), nullable=False),
            sa.Column("image_path", sa.Text(), nullable=False),
            sa.Column("processed_image_path", sa.Text(), nullable=True),
            sa.Column("original_filename", sa.String(length=255), nullable=True),
            sa.Column("width", sa.Integer(), nullable=True),
            sa.Column("height", sa.Integer(), nullable=True),
            sa.Column("processing_status", sa.String(length=50), nullable=True),
            sa.Column(
                "uploaded_at",
                sa.DateTime(timezone=True),
                server_default=sa.text("now()"),
                nullable=False,
            ),
            sa.UniqueConstraint("image_name"),
        )
        return

    image_columns = {column["name"] for column in inspector.get_columns("soil_images")}
    additions = {
        "original_filename": sa.Column("original_filename", sa.String(length=255), nullable=True),
        "width": sa.Column("width", sa.Integer(), nullable=True),
        "height": sa.Column("height", sa.Integer(), nullable=True),
        "processing_status": sa.Column("processing_status", sa.String(length=50), nullable=True),
    }
    for name, column in additions.items():
        if name not in image_columns:
            op.add_column("soil_images", column)

    if "uploaded_at" not in image_columns:
        op.add_column(
            "soil_images",
            sa.Column(
                "uploaded_at",
                sa.DateTime(timezone=True),
                server_default=sa.text("now()"),
                nullable=False,
            ),
        )


def downgrade() -> None:
    # This migration is intentionally backward-compatible: it does not remove
    # existing soil records or soil image metadata.
    pass
