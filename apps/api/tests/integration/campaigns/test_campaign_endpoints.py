"""Integration tests for campaign endpoints (ASGI transport)."""

from unittest.mock import AsyncMock, MagicMock, patch
from uuid import uuid4

import pytest
from httpx import AsyncClient

from tests.conftest import make_access_token
from src.models.campaign import CampaignStatus


def _auth(role: str = "manager") -> dict:
    uid, oid = uuid4(), uuid4()
    return {"Authorization": f"Bearer {make_access_token(uid, oid, role)}"}


@pytest.mark.asyncio
async def test_viewer_cannot_create_campaign(client: AsyncClient):
    resp = await client.post(
        "/api/v1/campaigns",
        json={"name": "Test Campaign"},
        headers=_auth("viewer"),
    )
    assert resp.status_code == 403


@pytest.mark.asyncio
async def test_analyst_cannot_create_campaign(client: AsyncClient):
    resp = await client.post(
        "/api/v1/campaigns",
        json={"name": "Test Campaign"},
        headers=_auth("analyst"),
    )
    assert resp.status_code == 403


@pytest.mark.asyncio
async def test_manager_can_attempt_create_campaign(client: AsyncClient):
    """Manager passes RBAC — service is mocked so no real DB needed."""
    from src.models.campaign import Campaign, CampaignStatus
    from datetime import date, datetime, timezone
    from decimal import Decimal

    mock_campaign = MagicMock(spec=Campaign)
    mock_campaign.id = uuid4()
    mock_campaign.org_id = uuid4()
    mock_campaign.space_id = None
    mock_campaign.name = "Q1 Campaign"
    mock_campaign.status = CampaignStatus.draft
    mock_campaign.objective = "Brand awareness"
    mock_campaign.start_date = date.today()
    mock_campaign.end_date = date.today()
    mock_campaign.budget_total = Decimal("0")
    mock_campaign.created_by = uuid4()
    mock_campaign.approved_by = None
    mock_campaign.created_at = datetime.now(timezone.utc)

    with patch("src.services.campaign.create_campaign", new_callable=AsyncMock, return_value=mock_campaign):
        resp = await client.post(
            "/api/v1/campaigns",
            json={"name": "Q1 Campaign", "objective": "Brand awareness"},
            headers=_auth("manager"),
        )
    assert resp.status_code != 403, "Manager should not be blocked by RBAC"


@pytest.mark.asyncio
async def test_campaign_transition_invalid_returns_error(client: AsyncClient):
    """Invalid state transitions must return a useful error, not 500."""
    campaign_id = uuid4()

    with patch("src.services.campaign.get_campaign", new_callable=AsyncMock) as mock_get:
        from src.models.campaign import Campaign, CampaignStatus
        mock_campaign = MagicMock(spec=Campaign)
        mock_campaign.status = CampaignStatus.completed
        mock_campaign.can_transition_to = lambda s: False
        mock_get.return_value = mock_campaign

        with patch("src.services.campaign.transition_status", new_callable=AsyncMock) as mock_trans:
            from src.core.exceptions import ConflictError
            mock_trans.side_effect = ConflictError("Cannot transition from 'completed'")

            with patch("src.core.dependencies.get_db") as mock_db:
                db_mock = AsyncMock()
                mock_db.return_value.__aenter__ = AsyncMock(return_value=db_mock)
                mock_db.return_value.__aexit__ = AsyncMock(return_value=False)

                resp = await client.post(
                    f"/api/v1/campaigns/{campaign_id}/transition",
                    json={"status": "live"},
                    headers=_auth("org_admin"),
                )

    assert resp.status_code == 409
    assert resp.json()["error"]["code"] == "conflict"


@pytest.mark.asyncio
async def test_list_campaigns_requires_auth(client: AsyncClient):
    resp = await client.get("/api/v1/campaigns")
    assert resp.status_code == 401


@pytest.mark.asyncio
async def test_budget_over_allocation_returns_409(client: AsyncClient):
    """Over-allocation must be blocked and return conflict, not 500."""
    budget_id = uuid4()

    with patch("src.services.budget.allocate", new_callable=AsyncMock) as mock_alloc:
        from src.core.exceptions import ConflictError
        mock_alloc.side_effect = ConflictError("Allocation would exceed budget total.")

        with patch("src.core.dependencies.get_db") as mock_db:
            db_mock = AsyncMock()
            mock_db.return_value.__aenter__ = AsyncMock(return_value=db_mock)
            mock_db.return_value.__aexit__ = AsyncMock(return_value=False)

            resp = await client.post(
                f"/api/v1/budgets/{budget_id}/allocate",
                json={"amount": "999999"},
                headers=_auth("manager"),
            )

    assert resp.status_code == 409
    assert "exceed" in resp.json()["error"]["message"].lower()
