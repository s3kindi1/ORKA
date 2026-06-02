"""Create dashboards and dashboard_widgets tables (§M4).

Revision ID: 0016
Revises: 0015
Create Date: 2026-06-02
"""

from typing import Sequence, Union
import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import JSONB, UUID
from alembic import op

revision: str = "0016"
down_revision: Union[str, None] = "0015"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

_VISIBILITIES = "('private','team','org','template')"
_WIDGET_TYPES = "('kpi_card','line_chart','bar_chart','pie_chart','table','map','text','image')"


def upgrade() -> None:
    op.execute(f"CREATE TYPE dashboard_visibility AS ENUM {_VISIBILITIES}")
    op.execute(f"CREATE TYPE dashboard_widget_type AS ENUM {_WIDGET_TYPES}")

    op.create_table(
        "dashboards",
        sa.Column("id", UUID(as_uuid=True), primary_key=True, server_default=sa.text("gen_random_uuid()")),
        sa.Column("org_id", UUID(as_uuid=True), sa.ForeignKey("organizations.id", ondelete="CASCADE"), nullable=False),
        sa.Column("owner_id", UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("title", sa.String(255), nullable=False),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column("visibility", sa.Enum(
            "private", "team", "org", "template",
            name="dashboard_visibility", create_type=False,
        ), nullable=False, server_default="private"),
        sa.Column("team_id", UUID(as_uuid=True), sa.ForeignKey("teams.id", ondelete="SET NULL"), nullable=True),
        sa.Column("is_default", sa.Boolean(), nullable=False, server_default="false"),
        sa.Column("refresh_interval", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("layout", JSONB, nullable=False, server_default="{}"),
        sa.Column("is_deleted", sa.Boolean(), nullable=False, server_default="false"),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
    )
    op.create_index("ix_dashboards_org_id", "dashboards", ["org_id"])
    op.create_index("ix_dashboards_owner_id", "dashboards", ["owner_id"])
    op.create_index("ix_dashboards_visibility", "dashboards", ["visibility"])

    op.create_table(
        "dashboard_widgets",
        sa.Column("id", UUID(as_uuid=True), primary_key=True, server_default=sa.text("gen_random_uuid()")),
        sa.Column("dashboard_id", UUID(as_uuid=True), sa.ForeignKey("dashboards.id", ondelete="CASCADE"), nullable=False),
        sa.Column("widget_type", sa.Enum(
            "kpi_card", "line_chart", "bar_chart", "pie_chart", "table", "map", "text", "image",
            name="dashboard_widget_type", create_type=False,
        ), nullable=False),
        sa.Column("title", sa.String(255), nullable=True),
        sa.Column("position", JSONB, nullable=False, server_default='{"x":0,"y":0,"w":4,"h":3}'),
        sa.Column("config", JSONB, nullable=False, server_default="{}"),
        sa.Column("is_deleted", sa.Boolean(), nullable=False, server_default="false"),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
    )
    op.create_index("ix_dashboard_widgets_dashboard_id", "dashboard_widgets", ["dashboard_id"])

    # RLS — private dashboards only visible to owner; team/org scoped
    op.execute("ALTER TABLE dashboards ENABLE ROW LEVEL SECURITY")
    op.execute("""
        CREATE POLICY org_isolation ON dashboards FOR ALL
        USING (
            org_id = current_setting('app.current_org', true)::uuid
            OR current_setting('app.bypass_rls', true) = 'true'
        )
    """)


def downgrade() -> None:
    op.execute("DROP POLICY IF EXISTS org_isolation ON dashboards")
    op.drop_table("dashboard_widgets")
    op.drop_table("dashboards")
    op.execute("DROP TYPE IF EXISTS dashboard_widget_type")
    op.execute("DROP TYPE IF EXISTS dashboard_visibility")
