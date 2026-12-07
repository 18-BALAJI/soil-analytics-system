"""add authentication, roles, sessions, audit and nullable ownership links

Revision ID: a91c7e2f4d10
Revises: 31a4d8c29e70
"""
from alembic import op
import sqlalchemy as sa

revision = "a91c7e2f4d10"
down_revision = "31a4d8c29e70"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "users",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("full_name", sa.String(160), nullable=False),
        sa.Column("email", sa.String(320), nullable=True),
        sa.Column("normalized_email", sa.String(320), nullable=True),
        sa.Column("phone_number", sa.String(20), nullable=True),
        sa.Column("password_hash", sa.String(256), nullable=False),
        sa.Column("is_email_verified", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("is_phone_verified", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.text("now()")),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.text("now()")),
        sa.Column("last_login_at", sa.DateTime(timezone=True), nullable=True),
        sa.UniqueConstraint("email", name="uq_users_email"),
        sa.UniqueConstraint("normalized_email", name="uq_users_normalized_email"),
        sa.UniqueConstraint("phone_number", name="uq_users_phone_number"),
    )
    op.create_index("ix_users_email", "users", ["email"])
    op.create_index("ix_users_normalized_email", "users", ["normalized_email"])
    op.create_index("ix_users_phone_number", "users", ["phone_number"])
    op.create_table(
        "roles",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("name", sa.String(32), nullable=False, unique=True),
    )
    op.create_table(
        "user_roles",
        sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("role_id", sa.Integer(), sa.ForeignKey("roles.id", ondelete="CASCADE"), primary_key=True),
    )
    op.create_table(
        "otp_verifications",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=True),
        sa.Column("identifier", sa.String(320), nullable=False),
        sa.Column("identifier_type", sa.String(8), nullable=False),
        sa.Column("purpose", sa.String(24), nullable=False),
        sa.Column("otp_hash", sa.String(128), nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("attempts", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("remember_me", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("consumed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.text("now()")),
    )
    op.create_index("ix_otp_verifications_user_id", "otp_verifications", ["user_id"])
    op.create_index("ix_otp_verifications_identifier", "otp_verifications", ["identifier"])
    op.create_table(
        "refresh_tokens",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("token_hash", sa.String(128), nullable=False, unique=True),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("remember_me", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("revoked_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.text("now()")),
    )
    op.create_index("ix_refresh_tokens_user_id", "refresh_tokens", ["user_id"])
    op.create_table(
        "login_audit_logs",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        sa.Column("event_type", sa.String(48), nullable=False),
        sa.Column("identifier_hash", sa.String(64), nullable=True),
        sa.Column("ip_address", sa.String(64), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.text("now()")),
    )
    op.create_index("ix_login_audit_logs_user_id", "login_audit_logs", ["user_id"])
    op.create_index("ix_login_audit_logs_identifier_hash", "login_audit_logs", ["identifier_hash"])
    op.add_column("soil_records", sa.Column("owner_id", sa.Integer(), nullable=True))
    op.create_foreign_key("fk_soil_records_owner", "soil_records", "users", ["owner_id"], ["id"], ondelete="SET NULL")
    op.create_index("ix_soil_records_owner_id", "soil_records", ["owner_id"])
    op.add_column("soil_images", sa.Column("owner_id", sa.Integer(), nullable=True))
    op.create_foreign_key("fk_soil_images_owner", "soil_images", "users", ["owner_id"], ["id"], ondelete="SET NULL")
    op.create_index("ix_soil_images_owner_id", "soil_images", ["owner_id"])
    op.bulk_insert(sa.table("roles", sa.column("name", sa.String())), [{"name": name} for name in ("ADMIN", "AGRONOMIST", "FARMER")])


def downgrade() -> None:
    op.drop_index("ix_soil_images_owner_id", table_name="soil_images")
    op.drop_constraint("fk_soil_images_owner", "soil_images", type_="foreignkey")
    op.drop_column("soil_images", "owner_id")
    op.drop_index("ix_soil_records_owner_id", table_name="soil_records")
    op.drop_constraint("fk_soil_records_owner", "soil_records", type_="foreignkey")
    op.drop_column("soil_records", "owner_id")
    op.drop_index("ix_login_audit_logs_identifier_hash", table_name="login_audit_logs")
    op.drop_index("ix_login_audit_logs_user_id", table_name="login_audit_logs")
    op.drop_table("login_audit_logs")
    op.drop_index("ix_refresh_tokens_user_id", table_name="refresh_tokens")
    op.drop_table("refresh_tokens")
    op.drop_index("ix_otp_verifications_identifier", table_name="otp_verifications")
    op.drop_index("ix_otp_verifications_user_id", table_name="otp_verifications")
    op.drop_table("otp_verifications")
    op.drop_table("user_roles")
    op.drop_table("roles")
    op.drop_index("ix_users_phone_number", table_name="users")
    op.drop_index("ix_users_normalized_email", table_name="users")
    op.drop_index("ix_users_email", table_name="users")
    op.drop_table("users")
