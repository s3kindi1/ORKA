"""Integration tests for dashboard endpoints — RBAC, 201/200/delete."""

from unittest.mock import AsyncMock, MagicMock, patch
from uuid import uuid4
from datetime import datetime, timezone

import pytest
from httpx import AsyncClient

from tests.conftest import make_access_token
from src.models.dashboard import DashboardVisibility


def _auth(role: str = "analyst") -> dict:
    uid, oid = uuid4(), uuid4()
    return {"Authorization": f"Bearer {make_access_token(uid, oid, role)}"}


def _mock_dashboard():
    from src.models.dashboard import Dashboard
    d = MagicMock(spec=Dashboard)
    d.id = uuid4()
    d.org_id = uuid4()
    d.owner_id = uuid4()
    d.title = "Test Dashboard"
    d.description = None
    d.visibility = DashboardVisibility.private
    d.team_id = None
    d.is_default = False
    d.refresh_interval = 0
    d.created_at = datetime.now(timezone.utc)
    d.updated_at = datetime.now(timezone.utc)
    return d


@pytest.mark.asyncio
async def test_list_dashboards_requires_auth(client: AsyncClient):
    resp = await client.get("/api/v1/dashboards")
    assert resp.status_code == 401


@pytest.mark.asyncio
async def test_viewer_can_list_dashboards(client: AsyncClient):
    with patch("src.services.dashboard.list_dashboards", new_callable=AsyncMock, return_value=[]):
        with patch("src.core.dependencies.get_db") as mock_db:
            db_mock = AsyncMock()
            mock_db.return_value.__aenter__ = AsyncMock(return_value=db_mock)
            mock_db.return_value.__aexit__ = AsyncMock(return_value=False)
            resp = await client.get("/api/v1/dashboards", headers=_auth("viewer"))
    assert resp.status_code == 200


@pytest.mark.asyncio
async def test_create_dashboard_returns_201(client: AsyncClient):
    mock_d = _mock_dashboard()
    with patch("src.services.dashboard.create_dashboard", new_callable=AsyncMock, return_value=mock_d):
        with patch("src.core.dependencies.get_db") as mock_db:
            db_mock = AsyncMock()
            mock_db.return_value.__aenter__ = AsyncMock(return_value=db_mock)
            mock_db.return_value.__aexit__ = AsyncMock(return_value=False)
            resp = await client.post(
                "/api/v1/dashboards",
                json={"title": "My Dashboard", "visibility": "private"},
                headers=_auth("analyst"),
            )
    assert resp.status_code == 201
    assert resp.json()["title"] == "Test Dashboard"


@pytest.mark.asyncio
async def test_dashboard_export_returns_202(client: AsyncClient):
    """Export must return 202 + job_id immediately."""
    dashboard_id = uuid4()
    from src.models.report import ReportJob, ReportFormat, ReportJobStatus

    mock_job = MagicMock(spec=ReportJob)
    mock_job.id = uuid4()

    with patch("src.services.report.create_report_job", new_callable=AsyncMock, return_value=mock_job):
        with patch("src.services.dashboard.get_dashboard", new_callable=AsyncMock, return_value=_mock_dashboard()):
            with patch("src.core.dependencies.get_db") as mock_db:
                db_mock = AsyncMock()
                mock_db.return_value.__aenter__ = AsyncMock(return_value=db_mock)
                mock_db.return_value.__aexit__ = AsyncMock(return_value=False)
                resp = await client.post(
                    f"/api/v1/dashboards/{dashboard_id}/export?fmt=pdf",
                    headers=_auth("manager"),
                )
    assert resp.status_code == 202
    assert "job_id" in resp.json()


@pytest.mark.asyncio
async def test_delete_non_owner_returns_403(client: AsyncClient):
    """Non-owner gets ForbiddenError → 403."""
    dashboard_id = uuid4()
    from src.core.exceptions import ForbiddenError

    with patch("src.services.dashboard.delete_dashboard", new_callable=AsyncMock,
               side_effect=ForbiddenError("Only the dashboard owner can edit.")):
        with patch("src.core.dependencies.get_db") as mock_db:
            db_mock = AsyncMock()
            mock_db.return_value.__aenter__ = AsyncMock(return_value=db_mock)
            mock_db.return_value.__aexit__ = AsyncMock(return_value=False)
            resp = await client.delete(
                f"/api/v1/dashboards/{dashboard_id}", headers=_auth("analyst")
            )
    assert resp.status_code == 403


@pytest.mark.asyncio
async def test_list_widgets_returns_tree(client: AsyncClient):
    """GET /dashboards/{id}/widgets returns the dashboard's widgets."""
    from datetime import datetime, timezone
    from src.models.dashboard import DashboardWidget, DashboardWidgetType

    dash_id = uuid4()
    w = MagicMock(spec=DashboardWidget)
    w.id = uuid4()
    w.dashboard_id = dash_id
    w.widget_type = DashboardWidgetType.kpi_card
    w.title = "Revenue"
    w.position = {"x": 0, "y": 0, "w": 6, "h": 2}
    w.config = {}
    w.created_at = datetime.now(timezone.utc)

    with patch("src.services.dashboard.list_widgets", new_callable=AsyncMock, return_value=[w]):
        with patch("src.core.dependencies.get_db") as mock_db:
            db_mock = AsyncMock()
            mock_db.return_value.__aenter__ = AsyncMock(return_value=db_mock)
            mock_db.return_value.__aexit__ = AsyncMock(return_value=False)
            resp = await client.get(f"/api/v1/dashboards/{dash_id}/widgets", headers=_auth("viewer"))
    assert resp.status_code == 200
    body = resp.json()
    assert len(body) == 1
    assert body[0]["widget_type"] == "kpi_card"
    assert body[0]["position"]["w"] == 6


@pytest.mark.asyncio
async def test_private_dashboard_hidden_from_non_owner(client: AsyncClient):
    """§M4: a private dashboard owned by someone else must be invisible
    (reported as 404, not 403, so existence isn't leaked)."""
    from src.core.exceptions import NotFoundError

    with patch("src.services.dashboard.get_dashboard_for_read", new_callable=AsyncMock,
               side_effect=NotFoundError("Dashboard not found.")):
        with patch("src.core.dependencies.get_db") as mock_db:
            db_mock = AsyncMock()
            mock_db.return_value.__aenter__ = AsyncMock(return_value=db_mock)
            mock_db.return_value.__aexit__ = AsyncMock(return_value=False)
            resp = await client.get(f"/api/v1/dashboards/{uuid4()}", headers=_auth("analyst"))
    assert resp.status_code == 404
