"""Influencer Intelligence routes (§M1)."""

from decimal import Decimal
from typing import Optional
from uuid import UUID

from fastapi import APIRouter, Depends, Query

from src.core.dependencies import DB, AuthCtx, require_role
from src.models.influencer import InfluencerPlatform, InfluencerTier
from src.models.membership import UserRole
from src.schemas.common import MessageResponse
from src.schemas.influencer import (
    AssignmentCreateRequest,
    AssignmentResponse,
    InfluencerCreateRequest,
    InfluencerResponse,
)
from src.services import influencer as inf_svc

router = APIRouter(prefix="/influencers", tags=["influencers"])


@router.get("", response_model=list[InfluencerResponse])
async def search_influencers(
    ctx: AuthCtx, db: DB,
    q: Optional[str] = Query(default=None, description="Handle or name search"),
    platform: Optional[InfluencerPlatform] = None,
    tier: Optional[InfluencerTier] = None,
    min_followers: Optional[int] = Query(default=None, ge=0),
    max_followers: Optional[int] = Query(default=None, ge=0),
    min_engagement: Optional[Decimal] = Query(default=None, ge=0),
    niche_tag: Optional[str] = None,
    limit: int = Query(default=25, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
) -> list[InfluencerResponse]:
    results = await inf_svc.search_influencers(
        db=db, org_id=ctx.org_id,
        query=q, platform=platform, tier=tier,
        min_followers=min_followers, max_followers=max_followers,
        min_engagement=min_engagement, niche_tag=niche_tag,
        limit=limit, offset=offset,
    )
    return [InfluencerResponse.model_validate(i) for i in results]


@router.post("", response_model=InfluencerResponse, status_code=201,
             dependencies=[Depends(require_role(UserRole.manager))])
async def create_influencer(body: InfluencerCreateRequest, ctx: AuthCtx, db: DB) -> InfluencerResponse:
    inf = await inf_svc.create_influencer(
        db=db, org_id=ctx.org_id, actor_id=ctx.user_id,
        handle=body.handle, platform=body.platform,
        full_name=body.full_name, profile_url=body.profile_url,
        follower_count=body.follower_count,
        avg_engagement_rate=body.avg_engagement_rate,
        niche_tags=body.niche_tags, tier=body.tier,
    )
    return InfluencerResponse.model_validate(inf)


@router.get("/{influencer_id}", response_model=InfluencerResponse)
async def get_influencer(influencer_id: UUID, ctx: AuthCtx, db: DB) -> InfluencerResponse:
    return InfluencerResponse.model_validate(
        await inf_svc.get_influencer(db=db, influencer_id=influencer_id)
    )


@router.post("/{influencer_id}/approve", response_model=InfluencerResponse,
             dependencies=[Depends(require_role(UserRole.manager))])
async def approve_influencer(influencer_id: UUID, ctx: AuthCtx, db: DB) -> InfluencerResponse:
    return InfluencerResponse.model_validate(
        await inf_svc.approve_influencer(db=db, influencer_id=influencer_id,
                                         org_id=ctx.org_id, actor_id=ctx.user_id)
    )


@router.post("/{influencer_id}/blocklist", response_model=InfluencerResponse,
             dependencies=[Depends(require_role(UserRole.manager))])
async def blocklist_influencer(influencer_id: UUID, ctx: AuthCtx, db: DB) -> InfluencerResponse:
    return InfluencerResponse.model_validate(
        await inf_svc.blocklist_influencer(db=db, influencer_id=influencer_id,
                                           org_id=ctx.org_id, actor_id=ctx.user_id)
    )
