"""Add organizations.join_code (workspace join code for member sign-up).

Revision ID: 0022
Revises: 0021
Create Date: 2026-06-07

Additive: a nullable unique code is added and backfilled with a unique value
for every existing organisation, then a unique index is created.
"""

import secrets
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0022"
down_revision: Union[str, None] = "0021"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"  # no 0/O/1/I


def _code(n: int = 8) -> str:
    return "".join(secrets.choice(_ALPHABET) for _ in range(n))


def upgrade() -> None:
    op.add_column("organizations", sa.Column("join_code", sa.String(length=16), nullable=True))

    # Backfill every existing org with a unique code.
    bind = op.get_bind()
    used: set[str] = {
        r[0]
        for r in bind.execute(
            sa.text("SELECT join_code FROM organizations WHERE join_code IS NOT NULL")
        ).fetchall()
    }
    rows = bind.execute(sa.text("SELECT id FROM organizations WHERE join_code IS NULL")).fetchall()
    for (org_id,) in rows:
        code = _code()
        while code in used:
            code = _code()
        used.add(code)
        bind.execute(
            sa.text("UPDATE organizations SET join_code = :c WHERE id = :i"),
            {"c": code, "i": org_id},
        )

    op.create_index("ix_organizations_join_code", "organizations", ["join_code"], unique=True)


def downgrade() -> None:
    op.drop_index("ix_organizations_join_code", table_name="organizations")
    op.drop_column("organizations", "join_code")
