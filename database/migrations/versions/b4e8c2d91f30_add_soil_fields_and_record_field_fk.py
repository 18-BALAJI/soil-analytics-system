"""Add structured soil_fields table and nullable field_id FK on soil_records.

Revision ID: b4e8c2d91f30
Revises: a91c7e2f4d10
Create Date: 2026-12-13
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "b4e8c2d91f30"
down_revision: Union[str, Sequence[str], None] = "a91c7e2f4d10"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "soil_fields",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("field_code", sa.String(length=80), nullable=False),
        sa.Column("farm_name", sa.String(length=255), nullable=True),
        sa.Column("field_name", sa.String(length=255), nullable=False),
        sa.Column("location", sa.String(length=255), nullable=True),
        sa.Column("area_value", sa.Float(), nullable=True),
        sa.Column("area_unit", sa.String(length=32), nullable=True, server_default="acres"),
        sa.Column("current_crop", sa.String(length=120), nullable=True),
        sa.Column("last_sampled_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("owner_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )
    op.create_index("ix_soil_fields_id", "soil_fields", ["id"])
    op.create_index("ix_soil_fields_field_code", "soil_fields", ["field_code"], unique=True)
    op.create_index("ix_soil_fields_owner_id", "soil_fields", ["owner_id"])

    op.add_column("soil_records", sa.Column("field_id", sa.Integer(), nullable=True))
    op.create_index("ix_soil_records_field_id", "soil_records", ["field_id"])
    op.create_foreign_key(
        "fk_soil_records_field_id",
        "soil_records",
        "soil_fields",
        ["field_id"],
        ["id"],
        ondelete="SET NULL",
    )


def downgrade() -> None:
    op.drop_constraint("fk_soil_records_field_id", "soil_records", type_="foreignkey")
    op.drop_index("ix_soil_records_field_id", table_name="soil_records")
    op.drop_column("soil_records", "field_id")

    op.drop_index("ix_soil_fields_owner_id", table_name="soil_fields")
    op.drop_index("ix_soil_fields_field_code", table_name="soil_fields")
    op.drop_index("ix_soil_fields_id", table_name="soil_fields")
    op.drop_table("soil_fields")
