"""Campaign management routes."""

from uuid import UUID

from fastapi import APIRouter, Depends, Query

from src.core.dependencies import DB, AuthCtx, require_role
from src.models.membership import UserRole
from src.schemas.campaign import (
    CampaignCreateRequest,
    CampaignResponse,
    CampaignTransitionRequest,
    CampaignUpdateRequest,
)
from src.schemas.common import MessageResponse, PaginatedResponse
from src.services import campaign as campaign_svc

router = APIRouter(prefix="/campaigns", tags=["campaigns"])


@router.post("", response_model=CampaignResponse, status_code=201,
             dependencies=[Depends(require_role(UserRole.manager))])
async def create_campaign(body: CampaignCreateRequest, ctx: AuthCtx, db: DB) -> CampaignResponse:
    c = await campaign_svc.create_campaign(
        db=db, org_id=ctx.org_id, actor_id=ctx.user_id,
        name=body.name, objective=body.objective,
        start_date=body.start_date, end_date=body.end_date,
        budget_total=body.budget_total, space_id=body.space_id,
    )
    return CampaignResponse.model_validate(c)


@router.get("", response_model=list[CampaignResponse])
async def list_campaigns(
    ctx: AuthCtx, db: DB,
    limit: int = Query(default=25, ge=1, le=100),
    space_id: UUID | None = Query(default=None),
) -> list[CampaignResponse]:
    campaigns = await campaign_svc.list_campaigns(
        db=db, org_id=ctx.org_id, limit=limit, space_id=space_id
    )
    return [CampaignResponse.model_validate(c) for c in campaigns]


@router.get("/{campaign_id}", response_model=CampaignResponse)
async def get_campaign(campaign_id: UUID, ctx: AuthCtx, db: DB) -> CampaignResponse:
    c = await campaign_svc.get_campaign(db=db, campaign_id=campaign_id)
    return CampaignResponse.model_validate(c)


@router.patch("/{campaign_id}", response_model=CampaignResponse,
              dependencies=[Depends(require_role(UserRole.manager))])
async def update_campaign(campaign_id: UUID, body: CampaignUpdateRequest,
                          ctx: AuthCtx, db: DB) -> CampaignResponse:
    c = await campaign_svc.update_campaign(
        db=db, campaign_id=campaign_id, org_id=ctx.org_id, actor_id=ctx.user_id,
        name=body.name, objective=body.objective,
        start_date=body.start_date, end_date=body.end_date,
        budget_total=body.budget_total,
    )
    return CampaignResponse.model_validate(c)


@router.post("/{campaign_id}/transition", response_model=CampaignResponse)
async def transition_campaign(campaign_id: UUID, body: CampaignTransitionRequest,
                               ctx: AuthCtx, db: DB) -> CampaignResponse:
    c = await campaign_svc.transition_status(
        db=db, campaign_id=campaign_id, org_id=ctx.org_id,
        actor_id=ctx.user_id, actor_role=ctx.role,
        new_status=body.status,
    )
    return CampaignResponse.model_validate(c)
