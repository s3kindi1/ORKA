"""Security tests — RBAC matrix: verify each role can only do what it's allowed."""

from unittest.mock import AsyncMock, MagicMock, patch
from uuid import uuid4

import pytest
from httpx import AsyncClient

from tests.conftest import make_access_token


def _auth(role: str) -> dict:
    uid, oid = uuid4(), uuid4()
    return {"Authorization": f"Bearer {make_access_token(uid, oid, role)}"}


@pytest.mark.asyncio
async def test_viewer_cannot_invite_users(client: AsyncClient):
    resp = await client.post(
        "/api/v1/users/invite",
        json={"email": "new@example.com", "role": "viewer"},
        headers=_auth("viewer"),
    )
    assert resp.status_code == 403
    assert resp.json()["error"]["code"] == "forbidden"


@pytest.mark.asyncio
async def test_analyst_cannot_invite_users(client: AsyncClient):
    resp = await client.post(
        "/api/v1/users/invite",
        json={"email": "new@example.com", "role": "viewer"},
        headers=_auth("analyst"),
    )
    assert resp.status_code == 403


@pytest.mark.asyncio
async def test_manager_cannot_invite_users(client: AsyncClient):
    resp = await client.post(
        "/api/v1/users/invite",
        json={"email": "new@example.com", "role": "viewer"},
        headers=_auth("manager"),
    )
    assert resp.status_code == 403


@pytest.mark.asyncio
async def test_org_admin_can_access_invite_endpoint(client: AsyncClient):
    """org_admin passes RBAC check — actual business logic may fail due to mocked DB,
    but the important thing is it does NOT return 403."""
    with patch("src.services.user.invite_user", new_callable=AsyncMock) as mock_inv:
        mock_inv.side_effect = Exception("DB not connected in unit test")
        with patch("src.db.session.get_db") as mock_db:
            db_mock = AsyncMock()
            mock_db.return_value.__aenter__ = AsyncMock(return_value=db_mock)
            mock_db.return_value.__aexit__ = AsyncMock(return_value=False)

            resp = await client.post(
                "/api/v1/users/invite",
                json={"email": "new@example.com", "role": "viewer"},
                headers=_auth("org_admin"),
            )
    # 403 would mean RBAC blocked it — any other status means it passed auth
    assert resp.status_code != 403


@pytest.mark.asyncio
async def test_viewer_cannot_suspend_user(client: AsyncClient):
    uid = uuid4()
    resp = await client.patch(
        f"/api/v1/users/{uid}/suspend",
        headers=_auth("viewer"),
    )
    assert resp.status_code == 403


@pytest.mark.asyncio
async def test_viewer_cannot_update_org(client: AsyncClient):
    resp = await client.patch(
        "/api/v1/organizations/me",
        json={"name": "Hacked"},
        headers=_auth("viewer"),
    )
    assert resp.status_code == 403


@pytest.mark.asyncio
async def test_unauthenticated_request_returns_401_not_403(client: AsyncClient):
    """Auth failure must return 401, not 403, to distinguish missing vs forbidden."""
    resp = await client.get("/api/v1/users/me")
    assert resp.status_code == 401


@pytest.mark.asyncio
async def test_error_envelope_never_leaks_stack_trace(client: AsyncClient):
    """Error responses must use the standard envelope and never expose stack traces."""
    resp = await client.get("/api/v1/users/me")
    data = resp.json()
    assert "error" in data
    assert "traceback" not in str(data).lower()
    assert "exception" not in data.get("error", {})
