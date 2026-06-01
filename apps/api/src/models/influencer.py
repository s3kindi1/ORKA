"""Influencer Intelligence data models (§M1)."""

import enum
from datetime import datetime
from decimal import Decimal
from typing import Optional
from uuid import UUID

from sqlalchemy import BigInteger, Enum as SAEnum, ForeignKey, Numeric, String, Text
from sqlalchemy.dialects.postgresql import ARRAY, JSONB, UUID as PGUUID
from sqlalchemy.orm import Mapped, mapped_column, relationship
from sqlalchemy import String as SAString

from src.models.base import Base, TimestampMixin, UUIDPrimaryKey


class InfluencerPlatform(str, enum.Enum):
    instagram = "instagram"
    tiktok = "tiktok"
    youtube = "youtube"
    twitter = "twitter"
    snapchat = "snapchat"


class InfluencerTier(str, enum.Enum):
    nano = "nano"       # < 10k
    micro = "micro"     # 10k–100k
    macro = "macro"     # 100k–1M
    mega = "mega"       # > 1M


class InfluencerStatus(str, enum.Enum):
    pending = "pending"
    approved = "approved"
    blocked = "blocked"


class AssignmentDeliverableStatus(str, enum.Enum):
    pending = "pending"
    in_progress = "in_progress"
    submitted = "submitted"
    approved = "approved"
    rejected = "rejected"


class PaymentStatus(str, enum.Enum):
    unpaid = "unpaid"
    partial = "partial"
    paid = "paid"


class Influencer(Base, UUIDPrimaryKey, TimestampMixin):
    """Influencer profile. Indexed for sub-second search across 100k+ rows.

    GIN index on niche_tags; trigram index on handle/full_name — see migration 0013.
    """

    __tablename__ = "influencers"

    org_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True),
        ForeignKey("organizations.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    handle: Mapped[str] = mapped_column(String(128), nullable=False, index=True)
    platform: Mapped[InfluencerPlatform] = mapped_column(
        SAEnum(InfluencerPlatform, name="influencer_platform", native_enum=True),
        nullable=False,
        index=True,
    )
    full_name: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    profile_url: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    bio: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    follower_count: Mapped[int] = mapped_column(BigInteger, nullable=False, default=0, index=True)
    avg_engagement_rate: Mapped[Decimal] = mapped_column(Numeric(5, 2), nullable=False, default=Decimal("0"))
    fake_follower_score: Mapped[Decimal] = mapped_column(Numeric(5, 2), nullable=False, default=Decimal("0"))
    # {geo: pct, ...} — top 3 geographies
    audience_geo_top3: Mapped[Optional[dict]] = mapped_column(JSONB, nullable=True)
    # {age_range: pct, ...}
    audience_age_split: Mapped[Optional[dict]] = mapped_column(JSONB, nullable=True)
    # Stored as JSONB array; GIN-indexed in migration for fast @> queries
    niche_tags: Mapped[Optional[list]] = mapped_column(JSONB, nullable=True, default=list)
    tier: Mapped[InfluencerTier] = mapped_column(
        SAEnum(InfluencerTier, name="influencer_tier", native_enum=True),
        nullable=False,
        index=True,
    )
    status: Mapped[InfluencerStatus] = mapped_column(
        SAEnum(InfluencerStatus, name="influencer_status", native_enum=True),
        default=InfluencerStatus.pending,
        nullable=False,
        index=True,
    )
    fake_follower_scored_at: Mapped[Optional[datetime]] = mapped_column(nullable=True)

    assignments: Mapped[list["InfluencerCampaignAssignment"]] = relationship(
        "InfluencerCampaignAssignment", back_populates="influencer", cascade="all, delete-orphan"
    )

    def __repr__(self) -> str:
        return f"<Influencer {self.handle}@{self.platform} tier={self.tier}>"


class InfluencerCampaignAssignment(Base, UUIDPrimaryKey, TimestampMixin):
    __tablename__ = "influencer_campaign_assignments"

    campaign_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True),
        ForeignKey("campaigns.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    influencer_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True),
        ForeignKey("influencers.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    agreed_fee: Mapped[Optional[Decimal]] = mapped_column(Numeric(12, 2), nullable=True)
    currency: Mapped[str] = mapped_column(String(3), nullable=False, default="OMR")
    # Array of {type, due_date, status, description}
    deliverables: Mapped[list] = mapped_column(JSONB, default=list, nullable=False)
    payment_status: Mapped[PaymentStatus] = mapped_column(
        SAEnum(PaymentStatus, name="influencer_payment_status", native_enum=True),
        default=PaymentStatus.unpaid,
        nullable=False,
    )
    # Snapshot of performance at last sync: {reach, impressions, clicks, conversions}
    performance_snapshot: Mapped[Optional[dict]] = mapped_column(JSONB, nullable=True)
    assigned_at: Mapped[datetime] = mapped_column(nullable=False, server_default="now()")

    influencer: Mapped["Influencer"] = relationship("Influencer", back_populates="assignments")
