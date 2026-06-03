"""Create spaces, space_members, space_budgets, budget_allocations (§M1b).

Revision ID: 0020
Revises: 0019
Create Date: 2026-06-03
"""

from typing import Sequence, Union

import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import UUID
from alembic import op

revision: str = "0020"
down_revision: Union[str, None] = "0019"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # ── spaces ────────────────────────────────────────────────────────
    op.create_table(
        "spaces",
        sa.Column("id", UUID(as_uuid=True), primary_key=True, server_default=sa.text("gen_random_uuid()")),
        sa.Column("org_id", UUID(as_uuid=True), sa.ForeignKey("organizations.id", ondelete="CASCADE"), nullable=False),
        sa.Column("name", sa.String(255), nullable=False),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column("visibility", sa.Enum("private", "public", name="space_visibility"),
                  nullable=False, server_default="private"),
        sa.Column("parent_space_id", UUID(as_uuid=True), sa.ForeignKey("spaces.id", ondelete="SET NULL"), nullable=True),
        sa.Column("owner_id", UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("created_by", UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("archived_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
    )
    op.create_index("ix_spaces_org_id", "spaces", ["org_id"])
    op.create_index("ix_spaces_parent", "spaces", ["parent_space_id"])

    # ── space_members (composite PK) ──────────────────────────────────
    op.create_table(
        "space_members",
        sa.Column("user_id", UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("space_id", UUID(as_uuid=True), sa.ForeignKey("spaces.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("role", sa.Enum("viewer", "contributor", "manager", "lead", name="space_member_role"),
                  nullable=False, server_default="viewer"),
        sa.Column("joined_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("invited_by", UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        sa.Column("avatar_url", sa.Text(), nullable=True),
        sa.Column("display_name", sa.Text(), nullable=True),
    )
    op.create_index("ix_space_members_space", "space_members", ["space_id"])

    # ── space_budgets ─────────────────────────────────────────────────
    op.create_table(
        "space_budgets",
        sa.Column("id", UUID(as_uuid=True), primary_key=True, server_default=sa.text("gen_random_uuid()")),
        sa.Column("space_id", UUID(as_uuid=True), sa.ForeignKey("spaces.id", ondelete="CASCADE"), nullable=False),
        sa.Column("period", sa.Enum("quarterly", "annual", "custom", name="space_budget_period"),
                  nullable=False, server_default="quarterly"),
        sa.Column("total_amount", sa.Numeric(14, 2), nullable=False),
        sa.Column("currency", sa.CHAR(3), nullable=False, server_default="OMR"),
        sa.Column("allocated_amount", sa.Numeric(14, 2), nullable=False, server_default="0"),
        sa.Column("spent_amount", sa.Numeric(12, 2), nullable=False, server_default="0"),
        sa.Column("status", sa.Enum("draft", "approved", "active", "closed", name="space_budget_status"),
                  nullable=False, server_default="draft"),
        sa.Column("approved_by", UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        sa.Column("approved_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
    )
    op.create_index("ix_space_budgets_space", "space_budgets", ["space_id"])

    # ── budget_allocations ────────────────────────────────────────────
    op.create_table(
        "budget_allocations",
        sa.Column("id", UUID(as_uuid=True), primary_key=True, server_default=sa.text("gen_random_uuid()")),
        sa.Column("space_budget_id", UUID(as_uuid=True), sa.ForeignKey("space_budgets.id", ondelete="CASCADE"), nullable=False),
        sa.Column("category", sa.String(64), nullable=False),
        sa.Column("allocated_amount", sa.Numeric(12, 2), nullable=False, server_default="0"),
        sa.Column("spent_amount", sa.Numeric(12, 2), nullable=False, server_default="0"),
        sa.Column("notes", sa.Text(), nullable=True),
    )
    op.create_index("ix_budget_allocations_budget", "budget_allocations", ["space_budget_id"])

    # ── RLS — org isolation on `spaces` (the org-scoped root) ─────────
    op.execute("ALTER TABLE spaces ENABLE ROW LEVEL SECURITY")
    op.execute("""
        CREATE POLICY org_isolation ON spaces FOR ALL
        USING (
            org_id = current_setting('app.current_org', true)::uuid
            OR current_setting('app.bypass_rls', true) = 'true'
        )
    """)


def downgrade() -> None:
    op.execute("DROP POLICY IF EXISTS org_isolation ON spaces")
    op.drop_table("budget_allocations")
    op.drop_table("space_budgets")
    op.drop_table("space_members")
    op.drop_table("spaces")
    op.execute("DROP TYPE IF EXISTS space_budget_status")
    op.execute("DROP TYPE IF EXISTS space_budget_period")
    op.execute("DROP TYPE IF EXISTS space_member_role")
    op.execute("DROP TYPE IF EXISTS space_visibility")
