"""Campaign service — creation, approval state machine, audit."""

from datetime import datetime, timezone
from decimal import Decimal
from typing import Optional
from uuid import UUID

import structlog
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from src.core.exceptions import ConflictError, ForbiddenError, NotFoundError
from src.models.campaign import Campaign, CampaignStatus
from src.models.membership import UserRole, has_minimum_role
from src.services.audit import write_audit_log

logger = structlog.get_logger()


async def create_campaign(
    *,
    db: AsyncSession,
    org_id: UUID,
    actor_id: UUID,
    name: str,
    objective: Optional[str] = None,
    start_date=None,
    end_date=None,
    budget_total: Optional[Decimal] = None,
    space_id: Optional[UUID] = None,
) -> Campaign:
    campaign = Campaign(
        org_id=org_id,
        space_id=space_id,
        name=name,
        objective=objective,
        start_date=start_date,
        end_date=end_date,
        budget_total=budget_total,
        created_by=actor_id,
        status=CampaignStatus.draft,
    )
    db.add(campaign)
    await db.flush()

    await write_audit_log(
        db=db, org_id=org_id, actor_id=actor_id,
        entity_type="campaign", entity_id=campaign.id,
        action="create", after={"name": name, "status": "draft"},
    )
    return campaign


async def update_campaign(
    *, db: AsyncSession, campaign_id: UUID, org_id: UUID, actor_id: UUID, **fields
) -> Campaign:
    campaign = await _get_or_404(db, campaign_id)
    if campaign.status not in (CampaignStatus.draft,):
        raise ConflictError("Only draft campaigns can be edited.")

    before = {"name": campaign.name, "objective": campaign.objective}
    for k, v in fields.items():
        if v is not None and hasattr(campaign, k):
            setattr(campaign, k, v)

    await write_audit_log(
        db=db, org_id=org_id, actor_id=actor_id,
        entity_type="campaign", entity_id=campaign_id,
        action="update", before=before, after={"name": campaign.name},
    )
    return campaign


async def transition_status(
    *,
    db: AsyncSession,
    campaign_id: UUID,
    org_id: UUID,
    actor_id: UUID,
    actor_role: UserRole,
    new_status: CampaignStatus,
) -> Campaign:
    """Advance or revert the campaign status via the allowed state machine."""
    campaign = await _get_or_404(db, campaign_id)

    if not campaign.can_transition_to(new_status):
        raise ConflictError(
            f"Cannot transition from '{campaign.status.value}' to '{new_status.value}'."
        )

    # Role checks per transition
    if new_status == CampaignStatus.pending_approval:
        if not has_minimum_role(actor_role, UserRole.manager):
            raise ForbiddenError("Manager role required to submit for approval.")

    elif new_status == CampaignStatus.approved:
        if not has_minimum_role(actor_role, UserRole.org_admin):
            raise ForbiddenError("Org admin role required to approve campaigns.")
        if str(campaign.created_by) == str(actor_id):
            raise ForbiddenError("Campaign creator cannot approve their own campaign.")
        campaign.approved_by = actor_id
        campaign.approved_at = datetime.now(timezone.utc)

    elif new_status in (CampaignStatus.live, CampaignStatus.completed):
        if not has_minimum_role(actor_role, UserRole.manager):
            raise ForbiddenError("Manager role required.")

    before_status = campaign.status.value
    campaign.status = new_status

    await write_audit_log(
        db=db, org_id=org_id, actor_id=actor_id,
        entity_type="campaign", entity_id=campaign_id,
        action=f"status_change.{new_status.value}",
        before={"status": before_status}, after={"status": new_status.value},
    )

    # Fire event-driven notifications on the relevant transitions.
    from src.models.notification import NotificationCategory, NotificationPriority
    from src.services.notification import create_notification

    if new_status == CampaignStatus.pending_approval:
        # Alert approvers that a campaign needs review (org-wide broadcast —
        # the notification system has no role-targeted delivery yet).
        await create_notification(
            db=db,
            org_id=org_id,
            user_id=None,
            type="campaign.pending_approval",
            category=NotificationCategory.campaign,
            title="Campaign awaiting approval",
            body=f"Campaign '{campaign.name}' was submitted and needs approval.",
            action_url="/campaigns?status=pending_approval",
            priority=NotificationPriority.high,
        )

    elif new_status == CampaignStatus.approved:
        # Notify the campaign owner their campaign was approved.
        await create_notification(
            db=db,
            org_id=org_id,
            user_id=campaign.created_by,
            type="campaign.approved",
            category=NotificationCategory.campaign,
            title="Campaign approved",
            body=f"Campaign '{campaign.name}' has been approved.",
            action_url=f"/campaigns/{campaign_id}",
            priority=NotificationPriority.high,
        )

    logger.info("campaign.status_changed",
                campaign_id=str(campaign_id), from_status=before_status, to_status=new_status.value)
    return campaign


async def get_campaign(*, db: AsyncSession, campaign_id: UUID) -> Campaign:
    return await _get_or_404(db, campaign_id)


async def list_campaigns(
    *, db: AsyncSession, org_id: UUID, limit: int = 25, cursor: Optional[str] = None,
    space_id: Optional[UUID] = None,
) -> list[Campaign]:
    # Bounded query — always a LIMIT
    q = select(Campaign).where(Campaign.org_id == org_id)
    if space_id is not None:
        q = q.where(Campaign.space_id == space_id)
    q = q.order_by(Campaign.created_at.desc()).limit(min(limit, 100))
    result = await db.execute(q)
    return list(result.scalars().all())


async def _get_or_404(db: AsyncSession, campaign_id: UUID) -> Campaign:
    result = await db.execute(select(Campaign).where(Campaign.id == campaign_id))
    campaign = result.scalar_one_or_none()
    if not campaign:
        raise NotFoundError("Campaign not found.")
    return campaign
