"""Integration tests for the shared team campaign calendar."""

from datetime import date, timedelta
from unittest.mock import AsyncMock, MagicMock, patch
from uuid import uuid4

import pytest
from httpx import AsyncClient

from tests.conftest import make_access_token


def _auth(role: str = "manager") -> dict:
    uid, oid = uuid4(), uuid4()
    return {"Authorization": f"Bearer {make_access_token(uid, oid, role)}"}


@pytest.mark.asyncio
async def test_list_requires_auth(client: AsyncClient):
    resp = await client.get("/api/v1/calendar-events?start=2026-06-01&end=2026-06-30")
    assert resp.status_code == 401


@pytest.mark.asyncio
async def test_create_requires_auth(client: AsyncClient):
    resp = await client.post("/api/v1/calendar-events", json={"title": "X", "start_date": "2026-06-10"})
    assert resp.status_code == 401


@pytest.mark.asyncio
async def test_end_before_start_rejected(client: AsyncClient):
    resp = await client.post(
        "/api/v1/calendar-events",
        json={"title": "Bad", "start_date": "2026-06-10", "end_date": "2026-06-05"},
        headers=_auth("manager"),
    )
    assert resp.status_code == 422


@pytest.mark.asyncio
async def test_create_books_a_slot(client: AsyncClient):
    """Any authenticated member can book a slot; single-day end defaults to start."""
    from src.models.calendar_event import CalendarEvent, CalendarEventType

    ev = MagicMock(spec=CalendarEvent)
    ev.id = uuid4()
    ev.org_id = uuid4()
    ev.title = "Summer Launch"
    ev.event_type = CalendarEventType.launch
    ev.start_date = date(2026, 6, 15)
    ev.end_date = date(2026, 6, 15)
    ev.all_day = True
    ev.campaign_id = None
    ev.notes = None
    ev.color = None
    ev.created_by = uuid4()
    ev.created_at = __import__("datetime").datetime.now()

    with patch("src.services.calendar_event.create_event", new_callable=AsyncMock, return_value=ev):
        with patch("src.core.dependencies.get_db") as mock_db:
            db_mock = AsyncMock()
            mock_db.return_value.__aenter__ = AsyncMock(return_value=db_mock)
            mock_db.return_value.__aexit__ = AsyncMock(return_value=False)
            resp = await client.post(
                "/api/v1/calendar-events",
                json={"title": "Summer Launch", "event_type": "launch", "start_date": "2026-06-15"},
                headers=_auth("analyst"),
            )
    assert resp.status_code == 201
    assert resp.json()["event_type"] == "launch"


@pytest.mark.asyncio
async def test_list_passes_window_to_service(client: AsyncClient):
    """The range query forwards start/end to the service (overlap window)."""
    with patch("src.services.calendar_event.list_events", new_callable=AsyncMock, return_value=[]) as mock_list:
        with patch("src.core.dependencies.get_db") as mock_db:
            db_mock = AsyncMock()
            mock_db.return_value.__aenter__ = AsyncMock(return_value=db_mock)
            mock_db.return_value.__aexit__ = AsyncMock(return_value=False)
            resp = await client.get(
                "/api/v1/calendar-events?start=2026-06-01&end=2026-06-30",
                headers=_auth("viewer"),
            )
    assert resp.status_code == 200
    assert resp.json() == []
    kwargs = mock_list.await_args.kwargs
    assert kwargs["start"] == date(2026, 6, 1)
    assert kwargs["end"] == date(2026, 6, 30)
