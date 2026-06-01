"""Create influencers + influencer_campaign_assignments.

Performance goal: search < 1s over 100k rows (AC-INF-01).
Indexes:
  - GIN on niche_tags (JSONB array) — fast @> containment queries
  - trigram on handle and full_name — fast ILIKE / similarity search
  - B-tree on follower_count, engagement_rate — range/sort queries
  - B-tree composite (org_id, status, tier) — filtered lists

Revision ID: 0013
Revises: 0012
Create Date: 2026-06-01
"""

from typing import Sequence, Union
import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import JSONB, NUMERIC, UUID
from alembic import op

revision: str = "0013"
down_revision: Union[str, None] = "0012"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.execute("CREATE TYPE influencer_platform AS ENUM ('instagram','tiktok','youtube','twitter','snapchat')")
    op.execute("CREATE TYPE influencer_tier AS ENUM ('nano','micro','macro','mega')")
    op.execute("CREATE TYPE influencer_status AS ENUM ('pending','approved','blocked')")
    op.execute("CREATE TYPE influencer_payment_status AS ENUM ('unpaid','partial','paid')")

    op.create_table(
        "influencers",
        sa.Column("id", UUID(as_uuid=True), primary_key=True, server_default=sa.text("gen_random_uuid()")),
        sa.Column("org_id", UUID(as_uuid=True), sa.ForeignKey("organizations.id", ondelete="CASCADE"), nullable=False),
        sa.Column("handle", sa.String(128), nullable=False),
        sa.Column("platform", sa.Enum("instagram","tiktok","youtube","twitter","snapchat",
                                      name="influencer_platform", create_type=False), nullable=False),
        sa.Column("full_name", sa.String(255), nullable=True),
        sa.Column("profile_url", sa.Text(), nullable=True),
        sa.Column("bio", sa.Text(), nullable=True),
        sa.Column("follower_count", sa.BigInteger(), nullable=False, server_default="0"),
        sa.Column("avg_engagement_rate", NUMERIC(5, 2), nullable=False, server_default="0"),
        sa.Column("fake_follower_score", NUMERIC(5, 2), nullable=False, server_default="0"),
        sa.Column("audience_geo_top3", JSONB, nullable=True),
        sa.Column("audience_age_split", JSONB, nullable=True),
        sa.Column("niche_tags", JSONB, nullable=True, server_default="[]"),
        sa.Column("tier", sa.Enum("nano","micro","macro","mega",
                                  name="influencer_tier", create_type=False), nullable=False),
        sa.Column("status", sa.Enum("pending","approved","blocked",
                                    name="influencer_status", create_type=False),
                  nullable=False, server_default="pending"),
        sa.Column("fake_follower_scored_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
    )

    # B-tree indexes for filtered list queries (org_id + status + tier)
    op.create_index("ix_influencers_org_id", "influencers", ["org_id"])
    op.create_index("ix_influencers_platform", "influencers", ["platform"])
    op.create_index("ix_influencers_tier", "influencers", ["tier"])
    op.create_index("ix_influencers_status", "influencers", ["status"])
    op.create_index("ix_influencers_follower_count", "influencers", ["follower_count"])
    op.create_index("ix_influencers_org_status_tier", "influencers", ["org_id", "status", "tier"])

    # GIN index on niche_tags JSONB array — supports @> containment in O(log n)
    op.execute("""
        CREATE INDEX ix_influencers_niche_tags_gin
        ON influencers USING GIN (niche_tags)
    """)

    # Trigram indexes for handle/full_name ILIKE search — AC-INF-01: < 1s @100k
    op.execute("""
        CREATE INDEX ix_influencers_handle_trgm
        ON influencers USING GIN (handle gin_trgm_ops)
    """)
    op.execute("""
        CREATE INDEX ix_influencers_fullname_trgm
        ON influencers USING GIN (full_name gin_trgm_ops)
    """)

    # RLS
    op.execute("ALTER TABLE influencers ENABLE ROW LEVEL SECURITY")
    op.execute("""
        CREATE POLICY org_isolation ON influencers FOR ALL
        USING (
            org_id = current_setting('app.current_org', true)::uuid
            OR current_setting('app.bypass_rls', true) = 'true'
        )
    """)

    op.create_table(
        "influencer_campaign_assignments",
        sa.Column("id", UUID(as_uuid=True), primary_key=True, server_default=sa.text("gen_random_uuid()")),
        sa.Column("campaign_id", UUID(as_uuid=True), sa.ForeignKey("campaigns.id", ondelete="CASCADE"), nullable=False),
        sa.Column("influencer_id", UUID(as_uuid=True), sa.ForeignKey("influencers.id", ondelete="CASCADE"), nullable=False),
        sa.Column("agreed_fee", NUMERIC(12, 2), nullable=True),
        sa.Column("currency", sa.String(3), nullable=False, server_default="OMR"),
        sa.Column("deliverables", JSONB, nullable=False, server_default="[]"),
        sa.Column("payment_status", sa.Enum("unpaid","partial","paid",
                                            name="influencer_payment_status", create_type=False),
                  nullable=False, server_default="unpaid"),
        sa.Column("performance_snapshot", JSONB, nullable=True),
        sa.Column("assigned_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
    )
    op.create_index("ix_assignments_campaign_id", "influencer_campaign_assignments", ["campaign_id"])
    op.create_index("ix_assignments_influencer_id", "influencer_campaign_assignments", ["influencer_id"])


def downgrade() -> None:
    op.execute("DROP POLICY IF EXISTS org_isolation ON influencers")
    op.drop_table("influencer_campaign_assignments")
    op.drop_table("influencers")
    op.execute("DROP TYPE IF EXISTS influencer_payment_status")
    op.execute("DROP TYPE IF EXISTS influencer_status")
    op.execute("DROP TYPE IF EXISTS influencer_tier")
    op.execute("DROP TYPE IF EXISTS influencer_platform")
