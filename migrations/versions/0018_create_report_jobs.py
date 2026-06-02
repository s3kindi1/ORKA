"""Create report_jobs table and password_reset_tokens (hardening — fixes Phase 1 deviation).

Revision ID: 0018
Revises: 0017
Create Date: 2026-06-02
"""

from typing import Sequence, Union
import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import JSONB, UUID
from alembic import op

revision: str = "0018"
down_revision: Union[str, None] = "0017"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

_REPORT_FORMATS = "('pdf','excel','pptx')"
_REPORT_STATUSES = "('pending','running','completed','failed')"


def upgrade() -> None:
    op.execute(f"CREATE TYPE report_format AS ENUM {_REPORT_FORMATS}")
    op.execute(f"CREATE TYPE report_job_status AS ENUM {_REPORT_STATUSES}")

    op.create_table(
        "report_jobs",
        sa.Column("id", UUID(as_uuid=True), primary_key=True, server_default=sa.text("gen_random_uuid()")),
        sa.Column("org_id", UUID(as_uuid=True), sa.ForeignKey("organizations.id", ondelete="CASCADE"), nullable=False),
        sa.Column("requested_by", UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        sa.Column("format", sa.Enum(
            "pdf", "excel", "pptx",
            name="report_format", create_type=False,
        ), nullable=False),
        sa.Column("status", sa.Enum(
            "pending", "running", "completed", "failed",
            name="report_job_status", create_type=False,
        ), nullable=False, server_default="pending"),
        # Parameters: entity_type (campaign/dashboard/media_plan), entity_id, date_range, filters
        sa.Column("parameters", JSONB, nullable=False, server_default="{}"),
        # Signed GCS URL (10-min expiry) — set on completion
        sa.Column("download_url", sa.Text(), nullable=True),
        sa.Column("error_detail", sa.Text(), nullable=True),
        sa.Column("completed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
    )
    op.create_index("ix_report_jobs_org_id", "report_jobs", ["org_id"])
    op.create_index("ix_report_jobs_requested_by", "report_jobs", ["requested_by"])
    op.create_index("ix_report_jobs_status", "report_jobs", ["status"])
    op.create_index("ix_report_jobs_created_at", "report_jobs", ["created_at"])

    # Hardening fix: proper password_reset_tokens table (Phase 1 deviation LOW-001)
    op.create_table(
        "password_reset_tokens",
        sa.Column("id", UUID(as_uuid=True), primary_key=True, server_default=sa.text("gen_random_uuid()")),
        sa.Column("user_id", UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("token_hash", sa.Text(), nullable=False, unique=True),
        sa.Column("used", sa.Boolean(), nullable=False, server_default="false"),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
    )
    op.create_index("ix_prt_user_id", "password_reset_tokens", ["user_id"])
    op.create_index("ix_prt_token_hash", "password_reset_tokens", ["token_hash"])


def downgrade() -> None:
    op.drop_table("password_reset_tokens")
    op.drop_table("report_jobs")
    op.execute("DROP TYPE IF EXISTS report_job_status")
    op.execute("DROP TYPE IF EXISTS report_format")
