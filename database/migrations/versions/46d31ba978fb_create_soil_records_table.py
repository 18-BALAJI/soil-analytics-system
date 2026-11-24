"""create soil records table

Revision ID: 46d31ba978fb
Revises: 
Create Date: 2026-11-24 09:57:40.213660

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

# revision identifiers, used by Alembic.
revision: str = '46d31ba978fb'
down_revision: Union[str, Sequence[str], None] = None
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None



def upgrade() -> None:
    op.create_table(
        "soil_records",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("sample_code", sa.String(length=100), nullable=False),
        sa.Column("nitrogen", sa.Float(), nullable=False),
        sa.Column("phosphorus", sa.Float(), nullable=False),
        sa.Column("potassium", sa.Float(), nullable=False),
        sa.Column("ph", sa.Float(), nullable=False),
        sa.Column("organic_matter", sa.Float(), nullable=False),
        sa.Column("moisture", sa.Float(), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("sample_code"),
    )

    op.create_index(
        op.f("ix_soil_records_id"),
        "soil_records",
        ["id"],
        unique=False,
    )


def downgrade() -> None:
    op.drop_index(
        op.f("ix_soil_records_id"),
        table_name="soil_records",
    )
    op.drop_table("soil_records")
