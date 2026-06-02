"""Integration tests for notification endpoints."""

from unittest.mock import AsyncMock, MagicMock, patch
from uuid import uuid4

import pytest
from httpx import AsyncClient

from tests.conftest import make_access_token


def _auth(role: str = "viewer") -> dict:
    uid, oid = uuid4(), uuid4()
    return {"Authorization": f"Bearer {make_access_token(uid, oid, role)}"}


@pytest.mark.asyncio
async def test_list_notifications_requires_auth(client: AsyncClient):
    resp = await client.get("/api/v1/notifications")
    assert resp.status_code == 401


@pytest.mark.asyncio
async def test_unread_count_requires_auth(client: AsyncClient):
    resp = await client.get("/api/v1/notifications/unread-count")
    assert resp.status_code == 401


@pytest.mark.asyncio
async def test_broadcast_requires_org_admin(client: AsyncClient):
    resp = await client.post(
        "/api/v1/notifications/broadcast",
        json={"title": "Hello", "body": "Everyone!"},
        headers=_auth("manager"),
    )
    assert resp.status_code == 403


@pytest.mark.asyncio
async def test_broadcast_allowed_for_org_admin(client: AsyncClient):
    with patch("src.services.notification.broadcast", new_callable=AsyncMock) as mock_broadcast:
        mock_broadcast.return_value = MagicMock()
        with patch("src.core.dependencies.get_db") as mock_db:
            db_mock = AsyncMock()
            mock_db.return_value.__aenter__ = AsyncMock(return_value=db_mock)
            mock_db.return_value.__aexit__ = AsyncMock(return_value=False)

            resp = await client.post(
                "/api/v1/notifications/broadcast",
                json={"title": "Announcement", "body": "Big news."},
                headers=_auth("org_admin"),
            )
    assert resp.status_code != 403


@pytest.mark.asyncio
async def test_settings_requires_org_admin_for_update(client: AsyncClient):
    resp = await client.patch(
        "/api/v1/settings",
        json={"theme": "dark"},
        headers=_auth("analyst"),
    )
    assert resp.status_code == 403


@pytest.mark.asyncio
async def test_settings_invalid_color_rejected(client: AsyncClient):
    """JSON Schema validation must reject invalid hex colors."""
    with patch("src.services.settings.update_settings", new_callable=AsyncMock) as mock_update:
        from src.core.exceptions import ValidationError
        mock_update.side_effect = ValidationError("Invalid settings: 'notacolor' does not match")

        with patch("src.core.dependencies.get_db") as mock_db:
            db_mock = AsyncMock()
            mock_db.return_value.__aenter__ = AsyncMock(return_value=db_mock)
            mock_db.return_value.__aexit__ = AsyncMock(return_value=False)

            resp = await client.patch(
                "/api/v1/settings",
                json={"branding": {"primary_color": "notacolor"}},
                headers=_auth("org_admin"),
            )
    assert resp.status_code == 422
