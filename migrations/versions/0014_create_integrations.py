"""Create integrations and integration_sync_logs tables.

Revision ID: 0014
Revises: 0013
Create Date: 2026-06-01
"""

from typing import Sequence, Union
import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import JSONB, UUID
from alembic import op

revision: str = "0014"
down_revision: Union[str, None] = "0013"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

_PROVIDERS = "('google_analytics','google_ads','meta_ads','linkedin_ads','tiktok_ads','twitter','youtube','crm_generic','erp_generic','webhook')"
_STATUSES = "('active','paused','error','disconnected')"
_SYNC_STATUSES = "('pending','running','completed','failed')"


def upgrade() -> None:
    op.execute(f"CREATE TYPE integration_provider AS ENUM {_PROVIDERS}")
    op.execute(f"CREATE TYPE integration_status AS ENUM {_STATUSES}")
    op.execute(f"CREATE TYPE sync_job_status AS ENUM {_SYNC_STATUSES}")

    op.create_table(
        "integrations",
        sa.Column("id", UUID(as_uuid=True), primary_key=True, server_default=sa.text("gen_random_uuid()")),
        sa.Column("org_id", UUID(as_uuid=True), sa.ForeignKey("organizations.id", ondelete="CASCADE"), nullable=False),
        sa.Column("provider", sa.Enum(*_PROVIDERS.strip("()").replace("'","").split(","),
                                      name="integration_provider", create_type=False), nullable=False),
        sa.Column("status", sa.Enum(*_STATUSES.strip("()").replace("'","").split(","),
                                    name="integration_status", create_type=False),
                  nullable=False, server_default="active"),
        sa.Column("credentials", JSONB, nullable=False, server_default="{}"),
        sa.Column("config", JSONB, nullable=False, server_default="{}"),
        sa.Column("last_synced_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("error_message", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
    )
    op.create_index("ix_integrations_org_id", "integrations", ["org_id"])
    op.create_unique_constraint("uq_integration_org_provider", "integrations", ["org_id", "provider"])

    op.create_table(
        "integration_sync_logs",
        sa.Column("id", UUID(as_uuid=True), primary_key=True, server_default=sa.text("gen_random_uuid()")),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("integration_id", UUID(as_uuid=True), sa.ForeignKey("integrations.id", ondelete="CASCADE"), nullable=False),
        sa.Column("org_id", UUID(as_uuid=True), sa.ForeignKey("organizations.id", ondelete="CASCADE"), nullable=False),
        sa.Column("status", sa.Enum(*_SYNC_STATUSES.strip("()").replace("'","").split(","),
                                    name="sync_job_status", create_type=False),
                  nullable=False, server_default="pending"),
        sa.Column("records_synced", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("error_detail", sa.Text(), nullable=True),
        sa.Column("completed_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.create_index("ix_sync_logs_integration_id", "integration_sync_logs", ["integration_id"])
    op.create_index("ix_sync_logs_org_id", "integration_sync_logs", ["org_id"])
    op.create_index("ix_sync_logs_created_at", "integration_sync_logs", ["created_at"])

    # RLS on integrations (credentials must be org-scoped)
    op.execute("ALTER TABLE integrations ENABLE ROW LEVEL SECURITY")
    op.execute("""
        CREATE POLICY org_isolation ON integrations FOR ALL
        USING (
            org_id = current_setting('app.current_org', true)::uuid
            OR current_setting('app.bypass_rls', true) = 'true'
        )
    """)


def downgrade() -> None:
    op.execute("DROP POLICY IF EXISTS org_isolation ON integrations")
    op.drop_table("integration_sync_logs")
    op.drop_table("integrations")
    op.execute("DROP TYPE IF EXISTS sync_job_status")
    op.execute("DROP TYPE IF EXISTS integration_status")
    op.execute("DROP TYPE IF EXISTS integration_provider")
