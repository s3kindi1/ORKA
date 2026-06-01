"""Create budgets, cost_centers, vendor_costs tables.

Revision ID: 0011
Revises: 0010
Create Date: 2026-06-01
"""

from typing import Sequence, Union
import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import UUID
from alembic import op

revision: str = "0011"
down_revision: Union[str, None] = "0010"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

_TENANT_TABLES = ["cost_centers", "vendor_costs", "budgets"]


def upgrade() -> None:
    op.execute("CREATE TYPE budget_status AS ENUM ('draft', 'pending_approval', 'approved')")
    op.execute("CREATE TYPE vendor_cost_status AS ENUM ('pending', 'approved', 'paid')")

    op.create_table(
        "budgets",
        sa.Column("id", UUID(as_uuid=True), primary_key=True, server_default=sa.text("gen_random_uuid()")),
        sa.Column("org_id", UUID(as_uuid=True), sa.ForeignKey("organizations.id", ondelete="CASCADE"), nullable=False),
        sa.Column("campaign_id", UUID(as_uuid=True), sa.ForeignKey("campaigns.id", ondelete="CASCADE"), nullable=True),
        sa.Column("name", sa.String(255), nullable=False),
        sa.Column("total_amount", sa.Numeric(14, 2), nullable=False),
        sa.Column("allocated_amount", sa.Numeric(14, 2), nullable=False, server_default="0"),
        sa.Column("actual_spend", sa.Numeric(14, 2), nullable=False, server_default="0"),
        sa.Column("currency", sa.String(3), nullable=False, server_default="OMR"),
        sa.Column("status", sa.Enum("draft", "pending_approval", "approved",
                                    name="budget_status", create_type=False),
                  nullable=False, server_default="draft"),
        sa.Column("approved_by", UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        sa.Column("created_by", UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        # DB-level guard against over-allocation — defense-in-depth on top of SELECT FOR UPDATE
        sa.CheckConstraint("allocated_amount <= total_amount", name="ck_budget_allocated_lte_total"),
    )
    op.create_index("ix_budgets_org_id", "budgets", ["org_id"])
    op.create_index("ix_budgets_campaign_id", "budgets", ["campaign_id"])

    op.create_table(
        "cost_centers",
        sa.Column("id", UUID(as_uuid=True), primary_key=True, server_default=sa.text("gen_random_uuid()")),
        sa.Column("org_id", UUID(as_uuid=True), sa.ForeignKey("organizations.id", ondelete="CASCADE"), nullable=False),
        sa.Column("budget_id", UUID(as_uuid=True), sa.ForeignKey("budgets.id", ondelete="CASCADE"), nullable=False),
        sa.Column("name", sa.String(255), nullable=False),
        sa.Column("allocated", sa.Numeric(14, 2), nullable=False),
        sa.Column("actual_spend", sa.Numeric(14, 2), nullable=False, server_default="0"),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
    )
    op.create_index("ix_cost_centers_org_id", "cost_centers", ["org_id"])
    op.create_index("ix_cost_centers_budget_id", "cost_centers", ["budget_id"])

    op.create_table(
        "vendor_costs",
        sa.Column("id", UUID(as_uuid=True), primary_key=True, server_default=sa.text("gen_random_uuid()")),
        sa.Column("org_id", UUID(as_uuid=True), sa.ForeignKey("organizations.id", ondelete="CASCADE"), nullable=False),
        sa.Column("budget_id", UUID(as_uuid=True), sa.ForeignKey("budgets.id", ondelete="CASCADE"), nullable=False),
        sa.Column("vendor_name", sa.String(255), nullable=False),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column("amount", sa.Numeric(14, 2), nullable=False),
        sa.Column("invoice_ref", sa.String(128), nullable=True),
        sa.Column("status", sa.Enum("pending", "approved", "paid",
                                    name="vendor_cost_status", create_type=False),
                  nullable=False, server_default="pending"),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
    )
    op.create_index("ix_vendor_costs_org_id", "vendor_costs", ["org_id"])
    op.create_index("ix_vendor_costs_budget_id", "vendor_costs", ["budget_id"])

    for table in _TENANT_TABLES:
        op.execute(f"ALTER TABLE {table} ENABLE ROW LEVEL SECURITY")
        op.execute(f"""
            CREATE POLICY org_isolation ON {table} FOR ALL
            USING (
                org_id = current_setting('app.current_org', true)::uuid
                OR current_setting('app.bypass_rls', true) = 'true'
            )
        """)


def downgrade() -> None:
    for table in _TENANT_TABLES:
        op.execute(f"DROP POLICY IF EXISTS org_isolation ON {table}")
    op.drop_table("vendor_costs")
    op.drop_table("cost_centers")
    op.drop_table("budgets")
    op.execute("DROP TYPE IF EXISTS vendor_cost_status")
    op.execute("DROP TYPE IF EXISTS budget_status")
