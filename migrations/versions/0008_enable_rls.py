"""Enable Row-Level Security on all tenant-scoped tables.

Policy: org_id = current_setting('app.current_org', true)::uuid
Bypass: current_setting('app.bypass_rls', true) = 'true'  (super_admin path)

The table OWNER bypasses RLS by default (owner privilege). For production,
separate orka_migrations (owner) and orka_api (subject to RLS) DB users are
recommended — tracked as LOW-003 in the security review.

Revision ID: 0008
Revises: 0007
Create Date: 2026-06-01
"""

from typing import Sequence, Union
from alembic import op

revision: str = "0008"
down_revision: Union[str, None] = "0007"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

# Tables that carry org_id and need tenant isolation
_TENANT_TABLES = [
    "memberships",
    "departments",
    "teams",
    "business_units",
    "brands",
    "subsidiaries",
    "audit_logs",
    "invitations",
]


def upgrade() -> None:
    for table in _TENANT_TABLES:
        op.execute(f"ALTER TABLE {table} ENABLE ROW LEVEL SECURITY")
        op.execute(f"""
            CREATE POLICY org_isolation ON {table}
            FOR ALL
            USING (
                org_id = current_setting('app.current_org', true)::uuid
                OR current_setting('app.bypass_rls', true) = 'true'
            )
        """)


def downgrade() -> None:
    for table in _TENANT_TABLES:
        op.execute(f"DROP POLICY IF EXISTS org_isolation ON {table}")
        op.execute(f"ALTER TABLE {table} DISABLE ROW LEVEL SECURITY")
