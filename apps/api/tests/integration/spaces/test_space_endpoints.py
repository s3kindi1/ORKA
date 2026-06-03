"""Integration tests for Spaces (§M1b) — auth, RBAC, over-allocation, visibility."""

from datetime import datetime, timezone
from decimal import Decimal
from unittest.mock import AsyncMock, MagicMock, patch
from uuid import uuid4

import pytest
from httpx import AsyncClient

from tests.conftest import make_access_token


def _auth(role: str = "manager") -> dict:
    uid, oid = uuid4(), uuid4()
    return {"Authorization": f"Bearer {make_access_token(uid, oid, role)}"}


@pytest.mark.asyncio
async def test_list_spaces_requires_auth(client: AsyncClient):
    resp = await client.get("/api/v1/spaces")
    assert resp.status_code == 401


@pytest.mark.asyncio
async def test_viewer_cannot_create_space(client: AsyncClient):
    resp = await client.post(
        "/api/v1/spaces",
        json={"name": "X", "visibility": "private"},
        headers=_auth("viewer"),
    )
    assert resp.status_code == 403


@pytest.mark.asyncio
async def test_analyst_cannot_create_space(client: AsyncClient):
    resp = await client.post(
        "/api/v1/spaces", json={"name": "X"}, headers=_auth("analyst"),
    )
    assert resp.status_code == 403


@pytest.mark.asyncio
async def test_manager_creates_space(client: AsyncClient):
    from src.models.space import Space, SpaceVisibility

    sp = MagicMock(spec=Space)
    sp.id = uuid4()
    sp.org_id = uuid4()
    sp.name = "GCC Q3"
    sp.description = None
    sp.visibility = SpaceVisibility.private
    sp.parent_space_id = None
    sp.owner_id = uuid4()
    sp.created_by = uuid4()
    sp.archived_at = None
    sp.created_at = datetime.now(timezone.utc)

    with patch("src.services.space.create_space", new_callable=AsyncMock, return_value=sp):
        with patch("src.core.dependencies.get_db") as mock_db:
            db_mock = AsyncMock()
            mock_db.return_value.__aenter__ = AsyncMock(return_value=db_mock)
            mock_db.return_value.__aexit__ = AsyncMock(return_value=False)
            resp = await client.post(
                "/api/v1/spaces", json={"name": "GCC Q3"}, headers=_auth("manager"),
            )
    assert resp.status_code == 201
    assert resp.json()["member_count"] == 1


@pytest.mark.asyncio
async def test_over_allocation_blocked(client: AsyncClient):
    """Allocating beyond the space budget total returns 422 (ValidationError)."""
    from src.core.exceptions import ValidationError

    with patch("src.services.space.create_allocation", new_callable=AsyncMock,
               side_effect=ValidationError("Allocation exceeds remaining budget.")):
        with patch("src.core.dependencies.get_db") as mock_db:
            db_mock = AsyncMock()
            mock_db.return_value.__aenter__ = AsyncMock(return_value=db_mock)
            mock_db.return_value.__aexit__ = AsyncMock(return_value=False)
            resp = await client.post(
                f"/api/v1/spaces/{uuid4()}/budget/allocations",
                json={"category": "paid_media", "allocated_amount": "999999"},
                headers=_auth("manager"),
            )
    assert resp.status_code == 422


@pytest.mark.asyncio
async def test_private_space_hidden_from_non_member(client: AsyncClient):
    """A private space the caller can't see is reported as 404 (no existence leak)."""
    from src.core.exceptions import NotFoundError

    with patch("src.services.space.get_space_for_read", new_callable=AsyncMock,
               side_effect=NotFoundError("Space not found.")):
        with patch("src.core.dependencies.get_db") as mock_db:
            db_mock = AsyncMock()
            mock_db.return_value.__aenter__ = AsyncMock(return_value=db_mock)
            mock_db.return_value.__aexit__ = AsyncMock(return_value=False)
            resp = await client.get(f"/api/v1/spaces/{uuid4()}", headers=_auth("viewer"))
    assert resp.status_code == 404
