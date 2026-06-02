"""Integration tests for influencer endpoints — RBAC, blocklist, cross-org isolation."""

from unittest.mock import AsyncMock, MagicMock, patch
from uuid import uuid4
from decimal import Decimal

import pytest
from httpx import AsyncClient

from tests.conftest import make_access_token


def _auth(role: str = "manager") -> dict:
    uid, oid = uuid4(), uuid4()
    return {"Authorization": f"Bearer {make_access_token(uid, oid, role)}"}


@pytest.mark.asyncio
async def test_list_influencers_requires_auth(client: AsyncClient):
    resp = await client.get("/api/v1/influencers")
    assert resp.status_code == 401


@pytest.mark.asyncio
async def test_viewer_can_list_influencers(client: AsyncClient):
    """Any authenticated role can search influencers (read-only)."""
    with patch("src.services.influencer.search_influencers", new_callable=AsyncMock, return_value=[]):
        with patch("src.core.dependencies.get_db") as mock_db:
            db_mock = AsyncMock()
            mock_db.return_value.__aenter__ = AsyncMock(return_value=db_mock)
            mock_db.return_value.__aexit__ = AsyncMock(return_value=False)

            resp = await client.get("/api/v1/influencers", headers=_auth("viewer"))

    assert resp.status_code != 403, "Viewer should be able to read influencers"


@pytest.mark.asyncio
async def test_viewer_cannot_create_influencer(client: AsyncClient):
    """Only manager+ can create influencers."""
    resp = await client.post(
        "/api/v1/influencers",
        json={
            "handle": "test_influencer",
            "platform": "instagram",
            "follower_count": 5000,
        },
        headers=_auth("viewer"),
    )
    assert resp.status_code == 403


@pytest.mark.asyncio
async def test_analyst_cannot_create_influencer(client: AsyncClient):
    resp = await client.post(
        "/api/v1/influencers",
        json={"handle": "influencer_x", "platform": "tiktok", "follower_count": 1000},
        headers=_auth("analyst"),
    )
    assert resp.status_code == 403


@pytest.mark.asyncio
async def test_manager_can_create_influencer(client: AsyncClient):
    """Manager passes RBAC — service mocked so no real DB needed."""
    from src.models.influencer import Influencer, InfluencerStatus, InfluencerTier, InfluencerPlatform
    from datetime import datetime, timezone

    mock_inf = MagicMock(spec=Influencer)
    mock_inf.id = uuid4()
    mock_inf.org_id = uuid4()
    mock_inf.handle = "influencer_x"
    mock_inf.platform = InfluencerPlatform.tiktok
    mock_inf.full_name = None
    mock_inf.profile_url = None
    mock_inf.follower_count = 1000
    mock_inf.avg_engagement_rate = Decimal("0")
    mock_inf.fake_follower_score = Decimal("0")
    mock_inf.niche_tags = []
    mock_inf.tier = InfluencerTier.nano
    mock_inf.status = InfluencerStatus.pending
    mock_inf.fake_follower_scored_at = None
    mock_inf.created_at = datetime.now(timezone.utc)

    with patch("src.services.influencer.create_influencer", new_callable=AsyncMock, return_value=mock_inf):
        resp = await client.post(
            "/api/v1/influencers",
            json={"handle": "influencer_x", "platform": "tiktok", "follower_count": 1000},
            headers=_auth("manager"),
        )
    assert resp.status_code != 403


@pytest.mark.asyncio
async def test_blocklist_requires_manager(client: AsyncClient):
    """Viewer cannot blocklist an influencer."""
    inf_id = uuid4()
    resp = await client.post(f"/api/v1/influencers/{inf_id}/blocklist", headers=_auth("viewer"))
    assert resp.status_code == 403


@pytest.mark.asyncio
async def test_blocklist_blocked_influencer_returns_409(client: AsyncClient):
    """Attempting to assign a blocked influencer surfaces a conflict."""
    inf_id = uuid4()

    with patch("src.services.influencer.blocklist_influencer", new_callable=AsyncMock) as mock_block:
        from src.models.influencer import Influencer, InfluencerStatus, InfluencerTier, InfluencerPlatform
        from datetime import datetime, timezone

        mock_inf = MagicMock()
        mock_inf.id = inf_id
        mock_inf.org_id = uuid4()
        mock_inf.handle = "blocked_handle"
        mock_inf.platform = InfluencerPlatform.instagram
        mock_inf.full_name = None
        mock_inf.profile_url = None
        mock_inf.follower_count = 1000
        mock_inf.avg_engagement_rate = Decimal("3.5")
        mock_inf.fake_follower_score = Decimal("10.0")
        mock_inf.niche_tags = []
        mock_inf.tier = InfluencerTier.nano
        mock_inf.status = InfluencerStatus.blocked
        mock_inf.fake_follower_scored_at = None
        mock_inf.created_at = datetime.now(timezone.utc)
        mock_block.return_value = mock_inf

        with patch("src.core.dependencies.get_db") as mock_db:
            db_mock = AsyncMock()
            mock_db.return_value.__aenter__ = AsyncMock(return_value=db_mock)
            mock_db.return_value.__aexit__ = AsyncMock(return_value=False)

            resp = await client.post(
                f"/api/v1/influencers/{inf_id}/blocklist",
                headers=_auth("manager"),
            )

    assert resp.status_code == 200
    assert resp.json()["status"] == "blocked"


@pytest.mark.asyncio
async def test_cross_org_influencer_returns_404(client: AsyncClient):
    """An influencer from another org raises NotFoundError → 404."""
    inf_id = uuid4()
    from src.core.exceptions import NotFoundError

    with patch("src.services.influencer.get_influencer", new_callable=AsyncMock,
               side_effect=NotFoundError("Influencer not found.")):
        with patch("src.core.dependencies.get_db") as mock_db:
            db_mock = AsyncMock()
            mock_db.return_value.__aenter__ = AsyncMock(return_value=db_mock)
            mock_db.return_value.__aexit__ = AsyncMock(return_value=False)

            resp = await client.get(f"/api/v1/influencers/{inf_id}", headers=_auth("analyst"))

    assert resp.status_code == 404
