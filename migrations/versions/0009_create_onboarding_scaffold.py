"""Create onboarding scaffold tables (full UX in Phase 4).

Revision ID: 0009
Revises: 0008
Create Date: 2026-06-01
"""

from typing import Sequence, Union
import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import JSONB, UUID
from alembic import op

revision: str = "0009"
down_revision: Union[str, None] = "0008"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.execute("CREATE TYPE onboarding_status AS ENUM ('in_progress', 'completed', 'skipped_all')")

    op.create_table(
        "onboarding_checklists",
        sa.Column("id", UUID(as_uuid=True), primary_key=True, server_default=sa.text("gen_random_uuid()")),
        sa.Column("org_id", UUID(as_uuid=True), sa.ForeignKey("organizations.id", ondelete="CASCADE"), nullable=False),
        sa.Column("name", sa.String(255), nullable=False),
        sa.Column("steps", JSONB, nullable=False, server_default="[]"),
        sa.Column("is_default", sa.Boolean(), nullable=False, server_default="false"),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
    )
    op.create_index("ix_onboarding_checklists_org_id", "onboarding_checklists", ["org_id"])

    op.create_table(
        "user_onboarding_progress",
        sa.Column("id", UUID(as_uuid=True), primary_key=True, server_default=sa.text("gen_random_uuid()")),
        sa.Column("user_id", UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("checklist_id", UUID(as_uuid=True), sa.ForeignKey("onboarding_checklists.id", ondelete="CASCADE"), nullable=False),
        sa.Column("completed_steps", JSONB, nullable=False, server_default="[]"),
        sa.Column("skipped_steps", JSONB, nullable=False, server_default="[]"),
        sa.Column("current_step", sa.Text(), nullable=True),
        sa.Column("status", sa.Enum("in_progress", "completed", "skipped_all", name="onboarding_status", create_type=False), nullable=False, server_default="in_progress"),
        sa.Column("completed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("started_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
    )
    op.create_unique_constraint("uq_onboarding_user_checklist", "user_onboarding_progress", ["user_id", "checklist_id"])

    op.create_table(
        "product_tours",
        sa.Column("id", UUID(as_uuid=True), primary_key=True, server_default=sa.text("gen_random_uuid()")),
        sa.Column("page_key", sa.String(128), nullable=False, unique=True),
        sa.Column("steps", JSONB, nullable=False, server_default="[]"),
        sa.Column("version", sa.Integer(), nullable=False, server_default="1"),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default="true"),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
    )

    op.create_table(
        "user_tour_views",
        sa.Column("user_id", UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("tour_id", UUID(as_uuid=True), sa.ForeignKey("product_tours.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("tour_version", sa.Integer(), nullable=False),
        sa.Column("dismissed_at", sa.DateTime(timezone=True), nullable=True),
    )


def downgrade() -> None:
    op.drop_table("user_tour_views")
    op.drop_table("product_tours")
    op.drop_table("user_onboarding_progress")
    op.drop_table("onboarding_checklists")
    op.execute("DROP TYPE IF EXISTS onboarding_status")
