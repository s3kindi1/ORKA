"""Social intelligence models — listening topics, mentions, sentiment."""

import enum
from datetime import datetime
from decimal import Decimal
from typing import Optional
from uuid import UUID

from sqlalchemy import Enum as SAEnum, ForeignKey, Numeric, String, Text
from sqlalchemy.dialects.postgresql import JSONB, UUID as PGUUID
from sqlalchemy.orm import Mapped, mapped_column

from src.models.base import Base, TimestampMixin, UUIDPrimaryKey


class SentimentLabel(str, enum.Enum):
    positive = "positive"
    neutral = "neutral"
    negative = "negative"
    crisis = "crisis"


class SocialPlatform(str, enum.Enum):
    twitter = "twitter"
    instagram = "instagram"
    tiktok = "tiktok"
    youtube = "youtube"
    linkedin = "linkedin"
    news = "news"
    web = "web"


class ListeningTopic(Base, UUIDPrimaryKey, TimestampMixin):
    """A brand/keyword/hashtag being monitored for social mentions."""

    __tablename__ = "listening_topics"

    org_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True),
        ForeignKey("organizations.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    name: Mapped[str] = mapped_column(String(255), nullable=False)
    # Keywords/hashtags/handles to track
    keywords: Mapped[list] = mapped_column(JSONB, default=list, nullable=False)
    is_active: Mapped[bool] = mapped_column(default=True, nullable=False)


class SocialMention(Base, UUIDPrimaryKey, TimestampMixin):
    """A single social mention matched to a listening topic."""

    __tablename__ = "social_mentions"

    org_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True),
        ForeignKey("organizations.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    topic_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True),
        ForeignKey("listening_topics.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    platform: Mapped[SocialPlatform] = mapped_column(
        SAEnum(SocialPlatform, name="social_platform", native_enum=True),
        nullable=False,
        index=True,
    )
    external_id: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    author_handle: Mapped[Optional[str]] = mapped_column(String(128), nullable=True)
    content_snippet: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    url: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    sentiment: Mapped[SentimentLabel] = mapped_column(
        SAEnum(SentimentLabel, name="sentiment_label", native_enum=True),
        default=SentimentLabel.neutral,
        nullable=False,
        index=True,
    )
    sentiment_score: Mapped[Optional[Decimal]] = mapped_column(Numeric(4, 3), nullable=True)
    reach: Mapped[int] = mapped_column(default=0, nullable=False)
    engagement: Mapped[int] = mapped_column(default=0, nullable=False)
    published_at: Mapped[Optional[datetime]] = mapped_column(nullable=True, index=True)
    # Raw API response (scrubbed of PII before storage)
    raw_data: Mapped[Optional[dict]] = mapped_column(JSONB, nullable=True)


class CompetitorProfile(Base, UUIDPrimaryKey, TimestampMixin):
    """Tracked competitor."""

    __tablename__ = "competitor_profiles"

    org_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True),
        ForeignKey("organizations.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    name: Mapped[str] = mapped_column(String(255), nullable=False)
    website: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    social_handles: Mapped[Optional[dict]] = mapped_column(JSONB, nullable=True)
    # Benchmark metrics snapshot updated by sync job
    benchmarks: Mapped[Optional[dict]] = mapped_column(JSONB, nullable=True)
    last_benchmarked_at: Mapped[Optional[datetime]] = mapped_column(nullable=True)
