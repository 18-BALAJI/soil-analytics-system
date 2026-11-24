"""set soil image record foreign key to set null

Revision ID: 31a4d8c29e70
Revises: 9d3f2b6c1458
Create Date: 2026-11-24
"""
from alembic import op
from sqlalchemy import inspect


revision = "31a4d8c29e70"
down_revision = "9d3f2b6c1458"
branch_labels = None
depends_on = None


def upgrade() -> None:
    bind = op.get_bind()
    constraints = inspect(bind).get_foreign_keys("soil_images")
    current = next(
        (
            constraint
            for constraint in constraints
            if constraint["constrained_columns"] == ["soil_id"]
        ),
        None,
    )
    if current and current.get("options", {}).get("ondelete", "").upper() == "SET NULL":
        return

    if current and current.get("name"):
        op.drop_constraint(current["name"], "soil_images", type_="foreignkey")
    op.create_foreign_key(
        "soil_images_soil_id_fkey",
        "soil_images",
        "soil_records",
        ["soil_id"],
        ["id"],
        ondelete="SET NULL",
    )


def downgrade() -> None:
    op.drop_constraint("soil_images_soil_id_fkey", "soil_images", type_="foreignkey")
    op.create_foreign_key(
        "soil_images_soil_id_fkey",
        "soil_images",
        "soil_records",
        ["soil_id"],
        ["id"],
    )
