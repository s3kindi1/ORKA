"""Create calendar_events table (shared team campaign calendar).

Revision ID: 0019
Revises: 0018
Create Date: 2026-06-03
"""

from typing import Sequence, Union

import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import UUID
from alembic import op

revision: str = "0019"
down_revision: Union[str, None] = "0018"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "calendar_events",
        sa.Column("id", UUID(as_uuid=True), primary_key=True, server_default=sa.text("gen_random_uuid()")),
        sa.Column("org_id", UUID(as_uuid=True), sa.ForeignKey("organizations.id", ondelete="CASCADE"), nullable=False),
        sa.Column("title", sa.String(255), nullable=False),
        sa.Column("event_type", sa.Enum("campaign", "launch", "meeting", "deadline", "review", "other",
                                        name="calendar_event_type"), nullable=False, server_default="campaign"),
        sa.Column("start_date", sa.Date(), nullable=False),
        sa.Column("end_date", sa.Date(), nullable=False),
        sa.Column("all_day", sa.Boolean(), nullable=False, server_default="true"),
        sa.Column("campaign_id", UUID(as_uuid=True), sa.ForeignKey("campaigns.id", ondelete="SET NULL"), nullable=True),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.Column("color", sa.String(16), nullable=True),
        sa.Column("created_by", UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
    )
    op.create_index("ix_calendar_events_org_id", "calendar_events", ["org_id"])
    op.create_index("ix_calendar_events_start_date", "calendar_events", ["start_date"])
    # Range queries filter by org + date window.
    op.create_index("ix_calendar_events_org_range", "calendar_events", ["org_id", "start_date", "end_date"])

    # RLS — org-scoped isolation (shared across all members of the org).
    op.execute("ALTER TABLE calendar_events ENABLE ROW LEVEL SECURITY")
    op.execute("""
        CREATE POLICY org_isolation ON calendar_events FOR ALL
        USING (
            org_id = current_setting('app.current_org', true)::uuid
            OR current_setting('app.bypass_rls', true) = 'true'
        )
    """)


def downgrade() -> None:
    op.execute("DROP POLICY IF EXISTS org_isolation ON calendar_events")
    op.drop_index("ix_calendar_events_org_range", table_name="calendar_events")
    op.drop_index("ix_calendar_events_start_date", table_name="calendar_events")
    op.drop_index("ix_calendar_events_org_id", table_name="calendar_events")
    op.drop_table("calendar_events")
    op.execute("DROP TYPE IF EXISTS calendar_event_type")
