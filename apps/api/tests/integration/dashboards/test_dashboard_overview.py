"""Integration tests for the GET /dashboard/overview endpoint."""

from decimal import Decimal
from unittest.mock import AsyncMock, patch
from uuid import uuid4

import pytest
from httpx import AsyncClient

from tests.conftest import make_access_token


def _auth(role: str = "viewer") -> dict:
    return {"Authorization": f"Bearer {make_access_token(uuid4(), uuid4(), role)}"}


@pytest.mark.asyncio
async def test_overview_requires_auth(client: AsyncClient):
    resp = await client.get("/api/v1/dashboard/overview")
    assert resp.status_code == 401


@pytest.mark.asyncio
async def test_overview_returns_aggregated_shape(client: AsyncClient):
    payload = {
        "campaigns": {"total": 3, "draft": 1, "pending_approval": 1, "approved": 0, "live": 1, "completed": 0},
        "budget": {
            "total": Decimal("1000"),
            "allocated": Decimal("600"),
            "spent": Decimal("250"),
            "utilization_pct": 25.0,
            "spaces": [{
                "space_id": str(uuid4()),
                "name": "HBB",
                "parent_space_id": None,
                "total_amount": Decimal("1000"),
                "allocated_amount": Decimal("600"),
                "spent_amount": Decimal("250"),
                "utilization_pct": 25.0,
            }],
        },
        "activity": [{"month": "Jun", "created": 3, "approved": 1}],
        "spaces_count": 1,
    }
    with patch(
        "src.api.v1.dashboard_overview.overview_svc.overview",
        new=AsyncMock(return_value=payload),
    ):
        resp = await client.get("/api/v1/dashboard/overview", headers=_auth("viewer"))

    assert resp.status_code == 200
    data = resp.json()
    assert data["campaigns"]["total"] == 3
    assert data["campaigns"]["live"] == 1
    assert data["budget"]["utilization_pct"] == 25.0
    assert data["budget"]["spaces"][0]["name"] == "HBB"
    assert data["spaces_count"] == 1
    assert data["activity"][0]["month"] == "Jun"
