"""align soil image upload timestamp

Revision ID: 6c1e8a73b521
Revises: 2b6f0c9d4a12
Create Date: 2026-11-24
"""
from alembic import op
import sqlalchemy as sa


revision = "6c1e8a73b521"
down_revision = "2b6f0c9d4a12"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("UPDATE soil_images SET uploaded_at = now() WHERE uploaded_at IS NULL")
    op.alter_column(
        "soil_images",
        "uploaded_at",
        existing_type=sa.DateTime(timezone=False),
        type_=sa.DateTime(timezone=True),
        nullable=False,
        server_default=sa.text("now()"),
    )


def downgrade() -> None:
    pass
