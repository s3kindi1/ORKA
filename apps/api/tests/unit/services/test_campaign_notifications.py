"""Unit tests for event-driven notifications emitted by campaign transitions."""

from unittest.mock import AsyncMock, MagicMock, patch
from uuid import uuid4

import pytest

from src.models.campaign import Campaign, CampaignStatus
from src.models.membership import UserRole
from src.models.notification import NotificationCategory
from src.services import campaign as campaign_svc


def _make_campaign(status: CampaignStatus, created_by) -> MagicMock:
    c = MagicMock(spec=Campaign)
    c.status = status
    c.name = "Q3 Launch"
    c.created_by = created_by
    c.can_transition_to = Campaign.can_transition_to.__get__(c, Campaign)
    return c


@pytest.mark.asyncio
async def test_submit_for_approval_broadcasts_notification():
    """Transition draft → pending_approval must alert approvers via an
    org-wide broadcast (user_id=None), category 'campaign'."""
    org_id, actor_id, cid = uuid4(), uuid4(), uuid4()
    campaign = _make_campaign(CampaignStatus.draft, created_by=actor_id)

    with (
        patch.object(campaign_svc, "_get_or_404", new=AsyncMock(return_value=campaign)),
        patch.object(campaign_svc, "write_audit_log", new=AsyncMock()),
        patch("src.services.notification.create_notification", new=AsyncMock()) as mock_notify,
    ):
        await campaign_svc.transition_status(
            db=MagicMock(),
            campaign_id=cid,
            org_id=org_id,
            actor_id=actor_id,
            actor_role=UserRole.manager,
            new_status=CampaignStatus.pending_approval,
        )

    mock_notify.assert_awaited_once()
    kwargs = mock_notify.await_args.kwargs
    assert kwargs["user_id"] is None  # broadcast to the whole org
    assert kwargs["category"] == NotificationCategory.campaign
    assert kwargs["type"] == "campaign.pending_approval"


@pytest.mark.asyncio
async def test_approval_notifies_campaign_owner():
    """Transition pending_approval → approved must notify the campaign owner
    (the creator), not broadcast."""
    org_id, approver_id, owner_id, cid = uuid4(), uuid4(), uuid4(), uuid4()
    campaign = _make_campaign(CampaignStatus.pending_approval, created_by=owner_id)

    with (
        patch.object(campaign_svc, "_get_or_404", new=AsyncMock(return_value=campaign)),
        patch.object(campaign_svc, "write_audit_log", new=AsyncMock()),
        patch("src.services.notification.create_notification", new=AsyncMock()) as mock_notify,
    ):
        await campaign_svc.transition_status(
            db=MagicMock(),
            campaign_id=cid,
            org_id=org_id,
            actor_id=approver_id,  # org_admin who is NOT the owner
            actor_role=UserRole.org_admin,
            new_status=CampaignStatus.approved,
        )

    mock_notify.assert_awaited_once()
    kwargs = mock_notify.await_args.kwargs
    assert kwargs["user_id"] == owner_id  # targeted at the owner
    assert kwargs["type"] == "campaign.approved"


@pytest.mark.asyncio
async def test_creator_cannot_self_approve_and_no_notification():
    """A creator approving their own campaign is forbidden — and no
    notification is emitted."""
    from src.core.exceptions import ForbiddenError

    org_id, owner_id, cid = uuid4(), uuid4(), uuid4()
    campaign = _make_campaign(CampaignStatus.pending_approval, created_by=owner_id)

    with (
        patch.object(campaign_svc, "_get_or_404", new=AsyncMock(return_value=campaign)),
        patch.object(campaign_svc, "write_audit_log", new=AsyncMock()),
        patch("src.services.notification.create_notification", new=AsyncMock()) as mock_notify,
    ):
        with pytest.raises(ForbiddenError):
            await campaign_svc.transition_status(
                db=MagicMock(),
                campaign_id=cid,
                org_id=org_id,
                actor_id=owner_id,  # same as creator → forbidden
                actor_role=UserRole.org_admin,
                new_status=CampaignStatus.approved,
            )

    mock_notify.assert_not_awaited()
