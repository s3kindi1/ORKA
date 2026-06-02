"""Integration tests for AI gateway endpoints — RBAC, labelling, rate-limit."""

from unittest.mock import AsyncMock, patch
from uuid import uuid4

import pytest
from httpx import AsyncClient

from tests.conftest import make_access_token


def _auth(role: str = "manager") -> dict:
    uid, oid = uuid4(), uuid4()
    return {"Authorization": f"Bearer {make_access_token(uid, oid, role)}"}


@pytest.mark.asyncio
async def test_ai_summary_requires_auth(client: AsyncClient):
    campaign_id = uuid4()
    resp = await client.post(f"/api/v1/ai/campaigns/{campaign_id}/summary")
    assert resp.status_code == 401


@pytest.mark.asyncio
async def test_ai_recommendations_requires_auth(client: AsyncClient):
    resp = await client.post("/api/v1/ai/recommendations", json={"context": {}})
    assert resp.status_code == 401


@pytest.mark.asyncio
async def test_ai_summary_response_is_labelled(client: AsyncClient):
    """AI summary must include is_ai_generated=True and a confidence score."""
    from src.services.ai_gateway import AIResponse, AITaskType

    mock_resp = AIResponse(
        content="This campaign focuses on brand awareness in Q1.",
        task_type=AITaskType.campaign_summary,
        model="claude-sonnet-4-6",
        confidence=0.85,
    )

    campaign_id = uuid4()

    with patch("src.api.v1.ai.ai_svc.generate_campaign_summary", new_callable=AsyncMock, return_value=mock_resp):
        with patch("src.core.dependencies.get_db") as mock_db:
            db_mock = AsyncMock()
            mock_db.return_value.__aenter__ = AsyncMock(return_value=db_mock)
            mock_db.return_value.__aexit__ = AsyncMock(return_value=False)
            db_mock.execute = AsyncMock(return_value=AsyncMock(scalar_one_or_none=AsyncMock(return_value=None)))

            resp = await client.post(
                f"/api/v1/ai/campaigns/{campaign_id}/summary",
                headers=_auth("analyst"),
            )

    assert resp.status_code == 200
    body = resp.json()
    assert body["is_ai_generated"] is True
    assert "confidence" in body
    assert body["confidence"] == pytest.approx(0.85)


@pytest.mark.asyncio
async def test_ai_rate_limit_returns_429(client: AsyncClient):
    """Exceeding per-org rate limit must return 429."""
    from src.core.exceptions import RateLimitError

    campaign_id = uuid4()

    with patch("src.services.ai_gateway.check_rate_limit", new_callable=AsyncMock,
               side_effect=RateLimitError("AI rate limit exceeded")):
        with patch("src.core.dependencies.get_db") as mock_db:
            db_mock = AsyncMock()
            mock_db.return_value.__aenter__ = AsyncMock(return_value=db_mock)
            mock_db.return_value.__aexit__ = AsyncMock(return_value=False)
            db_mock.execute = AsyncMock(return_value=AsyncMock(scalar_one_or_none=AsyncMock(return_value=None)))

            resp = await client.post(
                f"/api/v1/ai/campaigns/{campaign_id}/summary",
                headers=_auth("manager"),
            )

    assert resp.status_code == 429
