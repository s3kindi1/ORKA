"""Create media_plans, media_plan_channels, media_flights tables (§M5).

Revision ID: 0017
Revises: 0016
Create Date: 2026-06-02
"""

from typing import Sequence, Union
import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import JSONB, NUMERIC, UUID
from alembic import op

revision: str = "0017"
down_revision: Union[str, None] = "0016"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

_OBJECTIVES = "('awareness','consideration','conversion','retention')"
_PLAN_STATUSES = "('draft','approved','live','completed')"
_CHANNELS = "('google_search','google_display','meta','tiktok','linkedin','youtube','ooh','print','tv','radio','other')"
_FLIGHT_STATUSES = "('planned','live','paused','completed')"


def upgrade() -> None:
    op.execute(f"CREATE TYPE media_plan_objective AS ENUM {_OBJECTIVES}")
    op.execute(f"CREATE TYPE media_plan_status AS ENUM {_PLAN_STATUSES}")
    op.execute(f"CREATE TYPE media_channel AS ENUM {_CHANNELS}")
    op.execute(f"CREATE TYPE media_flight_status AS ENUM {_FLIGHT_STATUSES}")

    op.create_table(
        "media_plans",
        sa.Column("id", UUID(as_uuid=True), primary_key=True, server_default=sa.text("gen_random_uuid()")),
        sa.Column("org_id", UUID(as_uuid=True), sa.ForeignKey("organizations.id", ondelete="CASCADE"), nullable=False),
        sa.Column("campaign_id", UUID(as_uuid=True), sa.ForeignKey("campaigns.id", ondelete="SET NULL"), nullable=True),
        sa.Column("title", sa.String(255), nullable=False),
        sa.Column("objective", sa.Enum(
            "awareness", "consideration", "conversion", "retention",
            name="media_plan_objective", create_type=False,
        ), nullable=False),
        sa.Column("target_audience", JSONB, nullable=True),
        sa.Column("total_budget", NUMERIC(14, 2), nullable=False),
        sa.Column("currency", sa.String(3), nullable=False, server_default="OMR"),
        sa.Column("start_date", sa.Date(), nullable=False),
        sa.Column("end_date", sa.Date(), nullable=False),
        sa.Column("status", sa.Enum(
            "draft", "approved", "live", "completed",
            name="media_plan_status", create_type=False,
        ), nullable=False, server_default="draft"),
        sa.Column("approved_by", UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        sa.Column("approved_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_by", UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
    )
    op.create_index("ix_media_plans_org_id", "media_plans", ["org_id"])
    op.create_index("ix_media_plans_campaign_id", "media_plans", ["campaign_id"])
    op.create_index("ix_media_plans_status", "media_plans", ["status"])

    op.create_table(
        "media_plan_channels",
        sa.Column("id", UUID(as_uuid=True), primary_key=True, server_default=sa.text("gen_random_uuid()")),
        sa.Column("plan_id", UUID(as_uuid=True), sa.ForeignKey("media_plans.id", ondelete="CASCADE"), nullable=False),
        sa.Column("channel", sa.Enum(
            "google_search", "google_display", "meta", "tiktok", "linkedin",
            "youtube", "ooh", "print", "tv", "radio", "other",
            name="media_channel", create_type=False,
        ), nullable=False),
        sa.Column("allocated_budget", NUMERIC(14, 2), nullable=False, server_default="0"),
        sa.Column("objective_kpis", JSONB, nullable=True),
        sa.Column("notes", sa.Text(), nullable=True),
    )
    op.create_index("ix_media_plan_channels_plan_id", "media_plan_channels", ["plan_id"])

    op.create_table(
        "media_flights",
        sa.Column("id", UUID(as_uuid=True), primary_key=True, server_default=sa.text("gen_random_uuid()")),
        sa.Column("channel_id", UUID(as_uuid=True), sa.ForeignKey("media_plan_channels.id", ondelete="CASCADE"), nullable=False),
        sa.Column("title", sa.String(255), nullable=False),
        sa.Column("placement_type", sa.String(128), nullable=True),
        sa.Column("start_date", sa.Date(), nullable=False),
        sa.Column("end_date", sa.Date(), nullable=False),
        sa.Column("budget", NUMERIC(12, 2), nullable=False),
        sa.Column("creative_ref", sa.Text(), nullable=True),
        sa.Column("actual_spend", NUMERIC(12, 2), nullable=False, server_default="0"),
        sa.Column("status", sa.Enum(
            "planned", "live", "paused", "completed",
            name="media_flight_status", create_type=False,
        ), nullable=False, server_default="planned"),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
    )
    op.create_index("ix_media_flights_channel_id", "media_flights", ["channel_id"])
    op.create_index("ix_media_flights_status", "media_flights", ["status"])
    op.create_index("ix_media_flights_dates", "media_flights", ["start_date", "end_date"])

    # RLS on media_plans (org_id col)
    op.execute("ALTER TABLE media_plans ENABLE ROW LEVEL SECURITY")
    op.execute("""
        CREATE POLICY org_isolation ON media_plans FOR ALL
        USING (
            org_id = current_setting('app.current_org', true)::uuid
            OR current_setting('app.bypass_rls', true) = 'true'
        )
    """)


def downgrade() -> None:
    op.execute("DROP POLICY IF EXISTS org_isolation ON media_plans")
    op.drop_table("media_flights")
    op.drop_table("media_plan_channels")
    op.drop_table("media_plans")
    op.execute("DROP TYPE IF EXISTS media_flight_status")
    op.execute("DROP TYPE IF EXISTS media_channel")
    op.execute("DROP TYPE IF EXISTS media_plan_status")
    op.execute("DROP TYPE IF EXISTS media_plan_objective")
