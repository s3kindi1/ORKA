"""Create social_intelligence tables: listening_topics, social_mentions, competitor_profiles.

Revision ID: 0015
Revises: 0014
Create Date: 2026-06-01
"""

from typing import Sequence, Union
import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import JSONB, NUMERIC, UUID
from alembic import op

revision: str = "0015"
down_revision: Union[str, None] = "0014"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

_TENANT_TABLES = ["competitor_profiles", "social_mentions", "listening_topics"]


def upgrade() -> None:
    op.execute("CREATE TYPE sentiment_label AS ENUM ('positive','neutral','negative','crisis')")
    op.execute("CREATE TYPE social_platform AS ENUM ('twitter','instagram','tiktok','youtube','linkedin','news','web')")

    op.create_table(
        "listening_topics",
        sa.Column("id", UUID(as_uuid=True), primary_key=True, server_default=sa.text("gen_random_uuid()")),
        sa.Column("org_id", UUID(as_uuid=True), sa.ForeignKey("organizations.id", ondelete="CASCADE"), nullable=False),
        sa.Column("name", sa.String(255), nullable=False),
        sa.Column("keywords", JSONB, nullable=False, server_default="[]"),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default="true"),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
    )
    op.create_index("ix_listening_topics_org_id", "listening_topics", ["org_id"])

    op.create_table(
        "social_mentions",
        sa.Column("id", UUID(as_uuid=True), primary_key=True, server_default=sa.text("gen_random_uuid()")),
        sa.Column("org_id", UUID(as_uuid=True), sa.ForeignKey("organizations.id", ondelete="CASCADE"), nullable=False),
        sa.Column("topic_id", UUID(as_uuid=True), sa.ForeignKey("listening_topics.id", ondelete="CASCADE"), nullable=False),
        sa.Column("platform", sa.Enum("twitter","instagram","tiktok","youtube","linkedin","news","web",
                                      name="social_platform", create_type=False), nullable=False),
        sa.Column("external_id", sa.String(255), nullable=True),
        sa.Column("author_handle", sa.String(128), nullable=True),
        sa.Column("content_snippet", sa.Text(), nullable=True),
        sa.Column("url", sa.Text(), nullable=True),
        sa.Column("sentiment", sa.Enum("positive","neutral","negative","crisis",
                                       name="sentiment_label", create_type=False),
                  nullable=False, server_default="neutral"),
        sa.Column("sentiment_score", NUMERIC(4, 3), nullable=True),
        sa.Column("reach", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("engagement", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("published_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("raw_data", JSONB, nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
    )
    op.create_index("ix_social_mentions_org_id", "social_mentions", ["org_id"])
    op.create_index("ix_social_mentions_topic_id", "social_mentions", ["topic_id"])
    op.create_index("ix_social_mentions_sentiment", "social_mentions", ["sentiment"])
    op.create_index("ix_social_mentions_published_at", "social_mentions", ["published_at"])

    op.create_table(
        "competitor_profiles",
        sa.Column("id", UUID(as_uuid=True), primary_key=True, server_default=sa.text("gen_random_uuid()")),
        sa.Column("org_id", UUID(as_uuid=True), sa.ForeignKey("organizations.id", ondelete="CASCADE"), nullable=False),
        sa.Column("name", sa.String(255), nullable=False),
        sa.Column("website", sa.Text(), nullable=True),
        sa.Column("social_handles", JSONB, nullable=True),
        sa.Column("benchmarks", JSONB, nullable=True),
        sa.Column("last_benchmarked_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
    )
    op.create_index("ix_competitor_profiles_org_id", "competitor_profiles", ["org_id"])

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
    op.drop_table("competitor_profiles")
    op.drop_table("social_mentions")
    op.drop_table("listening_topics")
    op.execute("DROP TYPE IF EXISTS social_platform")
    op.execute("DROP TYPE IF EXISTS sentiment_label")
