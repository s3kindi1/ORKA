"""Integration tests for social intelligence endpoints — RBAC, crisis detection."""

from unittest.mock import AsyncMock, patch
from uuid import uuid4

import pytest
from httpx import AsyncClient

from tests.conftest import make_access_token


def _auth(role: str = "analyst") -> dict:
    uid, oid = uuid4(), uuid4()
    return {"Authorization": f"Bearer {make_access_token(uid, oid, role)}"}


@pytest.mark.asyncio
async def test_create_topic_requires_auth(client: AsyncClient):
    resp = await client.post("/api/v1/social/topics", params={"name": "Brand", "keywords": ["orka"]})
    assert resp.status_code == 401


@pytest.mark.asyncio
async def test_viewer_cannot_create_topic(client: AsyncClient):
    resp = await client.post(
        "/api/v1/social/topics",
        params={"name": "Test Brand"},
        headers=_auth("viewer"),
    )
    assert resp.status_code == 403


@pytest.mark.asyncio
async def test_analyst_can_create_topic(client: AsyncClient):
    """Analyst is the minimum role for creating topics; non-403 expected."""
    resp = await client.post(
        "/api/v1/social/topics",
        params={"name": "Test Brand"},
        headers=_auth("analyst"),
    )
    assert resp.status_code != 403


@pytest.mark.asyncio
async def test_list_topics_requires_auth(client: AsyncClient):
    resp = await client.get("/api/v1/social/topics")
    assert resp.status_code == 401


@pytest.mark.asyncio
async def test_sentiment_summary_returns_crisis_flag(client: AsyncClient):
    """Sentiment summary must include is_crisis boolean."""
    topic_id = uuid4()
    mock_summary = {
        "topic_id": str(topic_id),
        "days": 7,
        "total_mentions": 50,
        "sentiment": {"negative": 25, "neutral": 20, "positive": 5},
        "share_of_voice": {"twitter": 30000},
        "is_crisis": True,
        "negative_pct": 60.0,
    }

    with patch("src.services.social.get_sentiment_summary", new_callable=AsyncMock, return_value=mock_summary):
        with patch("src.core.dependencies.get_db") as mock_db:
            db_mock = AsyncMock()
            mock_db.return_value.__aenter__ = AsyncMock(return_value=db_mock)
            mock_db.return_value.__aexit__ = AsyncMock(return_value=False)

            resp = await client.get(
                f"/api/v1/social/topics/{topic_id}/summary",
                headers=_auth("analyst"),
            )

    assert resp.status_code == 200
    body = resp.json()
    assert "is_crisis" in body
    assert body["is_crisis"] is True
    assert "negative_pct" in body


@pytest.mark.asyncio
async def test_create_competitor_requires_analyst(client: AsyncClient):
    resp = await client.post(
        "/api/v1/social/competitors",
        params={"name": "CompetitorCo"},
        headers=_auth("viewer"),
    )
    assert resp.status_code == 403


@pytest.mark.asyncio
async def test_list_competitors_requires_auth(client: AsyncClient):
    resp = await client.get("/api/v1/social/competitors")
    assert resp.status_code == 401
