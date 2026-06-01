"""Create memberships, departments, teams, business_units, brands, subsidiaries.

Revision ID: 0004
Revises: 0003
Create Date: 2026-06-01
"""

from typing import Sequence, Union
import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import UUID
from alembic import op

revision: str = "0004"
down_revision: Union[str, None] = "0003"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

_HIERARCHY_TABLES = [
    "subsidiaries",
    "brands",
    "business_units",
    "teams",
    "departments",
]


def _create_hierarchy_table(name: str, self_fk: str) -> None:
    op.create_table(
        name,
        sa.Column("id", UUID(as_uuid=True), primary_key=True, server_default=sa.text("gen_random_uuid()")),
        sa.Column("org_id", UUID(as_uuid=True), sa.ForeignKey("organizations.id", ondelete="CASCADE"), nullable=False),
        sa.Column("name", sa.String(255), nullable=False),
        sa.Column("parent_id", UUID(as_uuid=True), sa.ForeignKey(f"{name}.id", ondelete="SET NULL"), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
    )
    op.create_index(f"ix_{name}_org_id", name, ["org_id"])


def upgrade() -> None:
    op.execute("CREATE TYPE user_role AS ENUM ('super_admin', 'org_admin', 'manager', 'analyst', 'finance', 'viewer')")

    # Hierarchy tables (departments must come before memberships — FK dependency)
    for tbl in reversed(_HIERARCHY_TABLES):
        _create_hierarchy_table(tbl, tbl)

    # Memberships — user ↔ org with role
    op.create_table(
        "memberships",
        sa.Column("id", UUID(as_uuid=True), primary_key=True, server_default=sa.text("gen_random_uuid()")),
        sa.Column("user_id", UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("org_id", UUID(as_uuid=True), sa.ForeignKey("organizations.id", ondelete="CASCADE"), nullable=False),
        sa.Column("role", sa.Enum("super_admin", "org_admin", "manager", "analyst", "finance", "viewer", name="user_role", create_type=False), nullable=False),
        sa.Column("department_id", UUID(as_uuid=True), sa.ForeignKey("departments.id", ondelete="SET NULL"), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
    )
    op.create_index("ix_memberships_user_id", "memberships", ["user_id"])
    op.create_index("ix_memberships_org_id", "memberships", ["org_id"])
    op.create_index("ix_memberships_role", "memberships", ["role"])
    op.create_unique_constraint("uq_membership_user_org", "memberships", ["user_id", "org_id"])


def downgrade() -> None:
    op.drop_table("memberships")
    for tbl in _HIERARCHY_TABLES:
        op.drop_table(tbl)
    op.execute("DROP TYPE IF EXISTS user_role")
