from datetime import datetime
from decimal import Decimal
from typing import Optional
from uuid import UUID

from pydantic import BaseModel, Field, HttpUrl

from src.models.influencer import InfluencerPlatform, InfluencerStatus, InfluencerTier, PaymentStatus


class InfluencerCreateRequest(BaseModel):
    handle: str = Field(min_length=1, max_length=128)
    platform: InfluencerPlatform
    full_name: Optional[str] = Field(default=None, max_length=255)
    profile_url: Optional[str] = None
    follower_count: int = Field(default=0, ge=0)
    avg_engagement_rate: Decimal = Field(default=Decimal("0"), ge=0)
    niche_tags: list[str] = Field(default_factory=list)
    tier: Optional[InfluencerTier] = None


class InfluencerResponse(BaseModel):
    id: UUID
    org_id: UUID
    handle: str
    platform: InfluencerPlatform
    full_name: Optional[str]
    profile_url: Optional[str]
    follower_count: int
    avg_engagement_rate: Decimal
    fake_follower_score: Decimal
    niche_tags: Optional[list]
    tier: InfluencerTier
    status: InfluencerStatus
    fake_follower_scored_at: Optional[datetime]
    created_at: datetime

    model_config = {"from_attributes": True}


class AssignmentCreateRequest(BaseModel):
    influencer_id: UUID
    agreed_fee: Optional[Decimal] = Field(default=None, ge=0)
    currency: str = Field(default="OMR", min_length=3, max_length=3)
    deliverables: list[dict] = Field(default_factory=list)


class AssignmentResponse(BaseModel):
    id: UUID
    campaign_id: UUID
    influencer_id: UUID
    agreed_fee: Optional[Decimal]
    currency: str
    deliverables: list
    payment_status: PaymentStatus

    model_config = {"from_attributes": True}
