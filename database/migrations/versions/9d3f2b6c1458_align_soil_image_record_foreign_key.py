"""align soil image foreign key

Revision ID: 9d3f2b6c1458
Revises: 6c1e8a73b521
Create Date: 2026-11-24
"""
from alembic import op
from sqlalchemy import inspect


revision = "9d3f2b6c1458"
down_revision = "6c1e8a73b521"
branch_labels = None
depends_on = None


def upgrade() -> None:
    bind = op.get_bind()
    constraints = inspect(bind).get_foreign_keys("soil_images")
    for constraint in constraints:
        if constraint["constrained_columns"] == ["soil_id"]:
            op.drop_constraint(
                constraint["name"],
                "soil_images",
                type_="foreignkey",
            )

    op.execute(
        "ALTER TABLE soil_images "
        "ADD CONSTRAINT soil_images_soil_id_fkey "
        "FOREIGN KEY (soil_id) REFERENCES soil_records(id) NOT VALID"
    )


def downgrade() -> None:
    op.drop_constraint(
        "soil_images_soil_id_fkey",
        "soil_images",
        type_="foreignkey",
    )
