"""Integration tests for platform integration endpoints — RBAC, sync 202 pattern."""

from unittest.mock import AsyncMock, MagicMock, patch
from uuid import uuid4
from datetime import datetime, timezone

import pytest
from httpx import AsyncClient

from tests.conftest import make_access_token


def _auth(role: str = "org_admin") -> dict:
    uid, oid = uuid4(), uuid4()
    return {"Authorization": f"Bearer {make_access_token(uid, oid, role)}"}


@pytest.mark.asyncio
async def test_list_integrations_requires_auth(client: AsyncClient):
    resp = await client.get("/api/v1/integrations")
    assert resp.status_code == 401


@pytest.mark.asyncio
async def test_manager_cannot_connect_integration(client: AsyncClient):
    """Only org_admin can connect an integration."""
    resp = await client.post(
        "/api/v1/integrations",
        json={"provider": "google_analytics", "credentials": {}, "config": {}},
        headers=_auth("manager"),
    )
    assert resp.status_code == 403


@pytest.mark.asyncio
async def test_viewer_cannot_connect_integration(client: AsyncClient):
    resp = await client.post(
        "/api/v1/integrations",
        json={"provider": "meta_ads", "credentials": {}, "config": {}},
        headers=_auth("viewer"),
    )
    assert resp.status_code == 403


@pytest.mark.asyncio
async def test_org_admin_can_connect_integration(client: AsyncClient):
    """org_admin passes RBAC gate — service mocked so no real DB needed."""
    from src.models.integration import Integration, IntegrationProvider, IntegrationStatus

    mock_int = MagicMock(spec=Integration)
    mock_int.id = uuid4()
    mock_int.org_id = uuid4()
    mock_int.provider = IntegrationProvider.meta_ads
    mock_int.status = IntegrationStatus.active
    mock_int.config = {}
    mock_int.last_synced_at = None

    with patch("src.services.integration.connect_integration", new_callable=AsyncMock, return_value=mock_int):
        resp = await client.post(
            "/api/v1/integrations",
            json={"provider": "meta_ads", "credentials": {}, "config": {}},
            headers=_auth("org_admin"),
        )
    assert resp.status_code != 403


@pytest.mark.asyncio
async def test_sync_returns_202(client: AsyncClient):
    """Sync endpoint must return 202 + sync_log_id immediately (async job)."""
    int_id = uuid4()
    log_id = uuid4()
    from src.models.integration import IntegrationSyncLog, SyncJobStatus

    mock_log = MagicMock(spec=IntegrationSyncLog)
    mock_log.id = log_id

    with patch("src.services.integration.trigger_sync", new_callable=AsyncMock, return_value=mock_log):
        with patch("src.core.dependencies.get_db") as mock_db:
            db_mock = AsyncMock()
            mock_db.return_value.__aenter__ = AsyncMock(return_value=db_mock)
            mock_db.return_value.__aexit__ = AsyncMock(return_value=False)

            resp = await client.post(
                f"/api/v1/integrations/{int_id}/sync",
                headers=_auth("manager"),
            )

    assert resp.status_code == 202
    assert "sync_log_id" in resp.json()


@pytest.mark.asyncio
async def test_disconnect_requires_org_admin(client: AsyncClient):
    int_id = uuid4()
    resp = await client.delete(f"/api/v1/integrations/{int_id}", headers=_auth("analyst"))
    assert resp.status_code == 403


@pytest.mark.asyncio
async def test_list_integrations_accessible_to_all_roles(client: AsyncClient):
    """All authenticated users can view integrations (credentials stripped from response)."""
    with patch("src.services.integration.list_integrations", new_callable=AsyncMock, return_value=[]):
        with patch("src.core.dependencies.get_db") as mock_db:
            db_mock = AsyncMock()
            mock_db.return_value.__aenter__ = AsyncMock(return_value=db_mock)
            mock_db.return_value.__aexit__ = AsyncMock(return_value=False)

            resp = await client.get("/api/v1/integrations", headers=_auth("viewer"))

    assert resp.status_code != 403
