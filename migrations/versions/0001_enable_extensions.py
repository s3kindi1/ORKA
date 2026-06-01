"""Enable required PostgreSQL extensions.

Revision ID: 0001
Revises:
Create Date: 2026-06-01

Extensions enabled:
  citext     — case-insensitive text (used for email columns)
  pgcrypto   — gen_random_uuid(), pgp_sym_encrypt() for sensitive fields
  pg_trgm    — trigram similarity index for full-text / influencer search

downgrade() is tested by running upgrade → downgrade → upgrade in CI.
"""

from typing import Sequence, Union

from alembic import op

revision: str = "0001"
down_revision: Union[str, None] = None
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.execute("CREATE EXTENSION IF NOT EXISTS citext")
    op.execute("CREATE EXTENSION IF NOT EXISTS pgcrypto")
    op.execute("CREATE EXTENSION IF NOT EXISTS pg_trgm")


def downgrade() -> None:
    # Drop in reverse dependency order.
    # CASCADE drops dependent objects — only safe in dev/test environments.
    op.execute("DROP EXTENSION IF EXISTS pg_trgm CASCADE")
    op.execute("DROP EXTENSION IF EXISTS pgcrypto CASCADE")
    op.execute("DROP EXTENSION IF EXISTS citext CASCADE")
