"""Integration tests for media plan endpoints — RBAC, budget guard, 202 export."""

from unittest.mock import AsyncMock, MagicMock, patch
from uuid import uuid4
from datetime import date, timedelta, datetime, timezone
from decimal import Decimal

import pytest
from httpx import AsyncClient

from tests.conftest import make_access_token


def _auth(role: str = "manager") -> dict:
    uid, oid = uuid4(), uuid4()
    return {"Authorization": f"Bearer {make_access_token(uid, oid, role)}"}


@pytest.mark.asyncio
async def test_list_plans_requires_auth(client: AsyncClient):
    resp = await client.get("/api/v1/media-plans")
    assert resp.status_code == 401


@pytest.mark.asyncio
async def test_viewer_cannot_create_plan(client: AsyncClient):
    today = date.today().isoformat()
    end = (date.today() + timedelta(days=30)).isoformat()
    resp = await client.post(
        "/api/v1/media-plans",
        json={"title": "Q1 Plan", "objective": "awareness",
              "total_budget": "5000", "start_date": today, "end_date": end},
        headers=_auth("viewer"),
    )
    assert resp.status_code == 403


@pytest.mark.asyncio
async def test_analyst_cannot_create_plan(client: AsyncClient):
    today = date.today().isoformat()
    end = (date.today() + timedelta(days=30)).isoformat()
    resp = await client.post(
        "/api/v1/media-plans",
        json={"title": "Q1 Plan", "objective": "awareness",
              "total_budget": "5000", "start_date": today, "end_date": end},
        headers=_auth("analyst"),
    )
    assert resp.status_code == 403


@pytest.mark.asyncio
async def test_manager_can_create_plan(client: AsyncClient):
    """Manager passes RBAC — service mocked so no real DB needed."""
    from src.models.media_plan import MediaPlan, MediaPlanObjective, MediaPlanStatus

    mock_plan = MagicMock(spec=MediaPlan)
    mock_plan.id = uuid4()
    mock_plan.org_id = uuid4()
    mock_plan.space_id = None
    mock_plan.campaign_id = None
    mock_plan.title = "Q1 Plan"
    mock_plan.objective = MediaPlanObjective.awareness
    mock_plan.total_budget = Decimal("5000")
    mock_plan.currency = "OMR"
    mock_plan.start_date = date.today()
    mock_plan.end_date = date.today() + timedelta(days=30)
    mock_plan.status = MediaPlanStatus.draft
    mock_plan.approved_by = None
    mock_plan.approved_at = None
    mock_plan.created_at = datetime.now(timezone.utc)

    with patch("src.services.media_plan.create_plan", new_callable=AsyncMock, return_value=mock_plan):
        today = date.today().isoformat()
        end = (date.today() + timedelta(days=30)).isoformat()
        resp = await client.post(
            "/api/v1/media-plans",
            json={"title": "Q1 Plan", "objective": "awareness",
                  "total_budget": "5000", "start_date": today, "end_date": end},
            headers=_auth("manager"),
        )
    assert resp.status_code != 403


@pytest.mark.asyncio
async def test_over_allocation_returns_409(client: AsyncClient):
    """Channel budget exceeding plan total → 409 ConflictError."""
    plan_id = uuid4()
    from src.core.exceptions import ConflictError

    with patch("src.services.media_plan.add_channel", new_callable=AsyncMock,
               side_effect=ConflictError("Channel allocation would exceed plan total.")):
        with patch("src.core.dependencies.get_db") as mock_db:
            db_mock = AsyncMock()
            mock_db.return_value.__aenter__ = AsyncMock(return_value=db_mock)
            mock_db.return_value.__aexit__ = AsyncMock(return_value=False)
            resp = await client.post(
                f"/api/v1/media-plans/{plan_id}/channels",
                json={"channel": "meta", "allocated_budget": "9999999"},
                headers=_auth("manager"),
            )
    assert resp.status_code == 409
    assert "exceed" in resp.json()["error"]["message"].lower()


@pytest.mark.asyncio
async def test_flight_outside_dates_returns_422(client: AsyncClient):
    """Flight dates outside plan range → 422 ValidationError."""
    plan_id = uuid4()
    channel_id = uuid4()
    from src.core.exceptions import ValidationError

    with patch("src.services.media_plan.add_flight", new_callable=AsyncMock,
               side_effect=ValidationError("Flight dates must fall within plan.")):
        with patch("src.core.dependencies.get_db") as mock_db:
            db_mock = AsyncMock()
            mock_db.return_value.__aenter__ = AsyncMock(return_value=db_mock)
            mock_db.return_value.__aexit__ = AsyncMock(return_value=False)
            yesterday = (date.today() - timedelta(days=1)).isoformat()
            tomorrow = date.today().isoformat()
            resp = await client.post(
                f"/api/v1/media-plans/{plan_id}/channels/{channel_id}/flights",
                json={"title": "Bad Flight", "start_date": yesterday,
                      "end_date": tomorrow, "budget": "200"},
                headers=_auth("manager"),
            )
    assert resp.status_code == 422


@pytest.mark.asyncio
async def test_export_returns_202(client: AsyncClient):
    """Media plan export enqueues a job and returns 202."""
    plan_id = uuid4()
    from src.models.report import ReportJob

    mock_job = MagicMock(spec=ReportJob)
    mock_job.id = uuid4()

    with patch("src.services.report.create_report_job", new_callable=AsyncMock, return_value=mock_job):
        with patch("src.core.dependencies.get_db") as mock_db:
            db_mock = AsyncMock()
            mock_db.return_value.__aenter__ = AsyncMock(return_value=db_mock)
            mock_db.return_value.__aexit__ = AsyncMock(return_value=False)
            resp = await client.post(
                f"/api/v1/media-plans/{plan_id}/export?fmt=excel",
                headers=_auth("manager"),
            )
    assert resp.status_code == 202
    assert "job_id" in resp.json()


@pytest.mark.asyncio
async def test_add_channel_returns_empty_flights(client: AsyncClient):
    """Regression: creating a channel must not lazy-load the flights
    relationship (MissingGreenlet 500). The route returns flights=[]."""
    from src.models.media_plan import MediaPlanChannel, MediaChannel as ChannelEnum

    plan_id = uuid4()
    ch = MagicMock(spec=MediaPlanChannel)
    ch.id = uuid4()
    ch.plan_id = plan_id
    ch.channel = ChannelEnum.meta
    ch.allocated_budget = Decimal("40000")
    ch.objective_kpis = None
    ch.notes = None

    with patch("src.services.media_plan.add_channel", new_callable=AsyncMock, return_value=ch):
        with patch("src.core.dependencies.get_db") as mock_db:
            db_mock = AsyncMock()
            mock_db.return_value.__aenter__ = AsyncMock(return_value=db_mock)
            mock_db.return_value.__aexit__ = AsyncMock(return_value=False)
            resp = await client.post(
                f"/api/v1/media-plans/{plan_id}/channels",
                json={"channel": "meta", "allocated_budget": "40000"},
                headers=_auth("manager"),
            )
    assert resp.status_code == 201
    assert resp.json()["flights"] == []


@pytest.mark.asyncio
async def test_calendar_returns_channels_with_flights(client: AsyncClient):
    """GET /media-plans/{id}/calendar returns the plan with its nested
    channel/flight tree for the Gantt."""
    from src.models.media_plan import (
        MediaPlan, MediaPlanChannel, MediaFlight,
        MediaPlanObjective, MediaPlanStatus, MediaChannel as ChannelEnum,
        MediaFlightStatus,
    )

    plan_id = uuid4()
    ch_id = uuid4()

    flight = MagicMock(spec=MediaFlight)
    flight.id = uuid4()
    flight.channel_id = ch_id
    flight.title = "June Burst"
    flight.placement_type = "feed"
    flight.start_date = date.today()
    flight.end_date = date.today() + timedelta(days=20)
    flight.budget = Decimal("15000")
    flight.actual_spend = Decimal("0")
    flight.status = MediaFlightStatus.planned

    channel = MagicMock(spec=MediaPlanChannel)
    channel.id = ch_id
    channel.plan_id = plan_id
    channel.channel = ChannelEnum.meta
    channel.allocated_budget = Decimal("40000")
    channel.objective_kpis = None
    channel.notes = None
    channel.flights = [flight]

    plan = MagicMock(spec=MediaPlan)
    plan.id = plan_id
    plan.org_id = uuid4()
    plan.space_id = None
    plan.campaign_id = None
    plan.title = "Gantt Plan"
    plan.objective = MediaPlanObjective.awareness
    plan.total_budget = Decimal("100000")
    plan.currency = "OMR"
    plan.start_date = date.today()
    plan.end_date = date.today() + timedelta(days=90)
    plan.status = MediaPlanStatus.draft
    plan.approved_by = None
    plan.approved_at = None
    plan.created_at = datetime.now(timezone.utc)
    plan.channels = [channel]

    with patch("src.services.media_plan.get_plan", new_callable=AsyncMock, return_value=plan):
        with patch("src.core.dependencies.get_db") as mock_db:
            db_mock = AsyncMock()
            mock_db.return_value.__aenter__ = AsyncMock(return_value=db_mock)
            mock_db.return_value.__aexit__ = AsyncMock(return_value=False)
            resp = await client.get(
                f"/api/v1/media-plans/{plan_id}/calendar",
                headers=_auth("manager"),
            )
    assert resp.status_code == 200
    body = resp.json()
    assert len(body["channels"]) == 1
    assert body["channels"][0]["channel"] == "meta"
    assert len(body["channels"][0]["flights"]) == 1
    assert body["channels"][0]["flights"][0]["title"] == "June Burst"
