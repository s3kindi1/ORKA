"""Link campaigns and media_plans to spaces (additive, nullable space_id).

Revision ID: 0021
Revises: 0020
Create Date: 2026-06-03

Non-destructive: existing rows keep space_id = NULL (org-level). New rows may
be scoped to a space.
"""

from typing import Sequence, Union

import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import UUID
from alembic import op

revision: str = "0021"
down_revision: Union[str, None] = "0020"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "campaigns",
        sa.Column("space_id", UUID(as_uuid=True), sa.ForeignKey("spaces.id", ondelete="SET NULL"), nullable=True),
    )
    op.create_index("ix_campaigns_space_id", "campaigns", ["space_id"])

    op.add_column(
        "media_plans",
        sa.Column("space_id", UUID(as_uuid=True), sa.ForeignKey("spaces.id", ondelete="SET NULL"), nullable=True),
    )
    op.create_index("ix_media_plans_space_id", "media_plans", ["space_id"])


def downgrade() -> None:
    op.drop_index("ix_media_plans_space_id", table_name="media_plans")
    op.drop_column("media_plans", "space_id")
    op.drop_index("ix_campaigns_space_id", table_name="campaigns")
    op.drop_column("campaigns", "space_id")
