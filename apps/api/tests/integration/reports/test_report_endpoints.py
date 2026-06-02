"""Integration tests for report job endpoints — 202 pattern, status polling."""

from unittest.mock import AsyncMock, MagicMock, patch
from uuid import uuid4
from datetime import datetime, timezone

import pytest
from httpx import AsyncClient

from tests.conftest import make_access_token
from src.models.report import ReportFormat, ReportJobStatus


def _auth(role: str = "analyst") -> dict:
    uid, oid = uuid4(), uuid4()
    return {"Authorization": f"Bearer {make_access_token(uid, oid, role)}"}


def _mock_job(status: ReportJobStatus = ReportJobStatus.pending):
    from src.models.report import ReportJob
    j = MagicMock(spec=ReportJob)
    j.id = uuid4()
    j.org_id = uuid4()
    j.requested_by = uuid4()
    j.format = ReportFormat.pdf
    j.status = status
    j.download_url = "https://storage.example.com/signed-url" if status == ReportJobStatus.completed else None
    j.error_detail = None
    j.completed_at = datetime.now(timezone.utc) if status == ReportJobStatus.completed else None
    j.expires_at = None
    j.created_at = datetime.now(timezone.utc)
    return j


@pytest.mark.asyncio
async def test_create_report_requires_auth(client: AsyncClient):
    resp = await client.post("/api/v1/reports", json={"format": "pdf", "parameters": {}})
    assert resp.status_code == 401


@pytest.mark.asyncio
async def test_create_report_returns_202(client: AsyncClient):
    mock_job = _mock_job()

    with patch("src.services.report.create_report_job", new_callable=AsyncMock, return_value=mock_job):
        with patch("src.core.dependencies.get_db") as mock_db:
            db_mock = AsyncMock()
            mock_db.return_value.__aenter__ = AsyncMock(return_value=db_mock)
            mock_db.return_value.__aexit__ = AsyncMock(return_value=False)
            resp = await client.post(
                "/api/v1/reports",
                json={"format": "pdf", "parameters": {"entity_type": "campaign"}},
                headers=_auth("analyst"),
            )

    assert resp.status_code == 202
    body = resp.json()
    assert body["status"] == "pending"
    assert body["download_url"] is None


@pytest.mark.asyncio
async def test_poll_completed_job_returns_download_url(client: AsyncClient):
    """A completed job must return a non-null download_url."""
    job_id = uuid4()
    mock_job = _mock_job(ReportJobStatus.completed)
    mock_job.id = job_id

    with patch("src.services.report.get_report_job", new_callable=AsyncMock, return_value=mock_job):
        with patch("src.core.dependencies.get_db") as mock_db:
            db_mock = AsyncMock()
            mock_db.return_value.__aenter__ = AsyncMock(return_value=db_mock)
            mock_db.return_value.__aexit__ = AsyncMock(return_value=False)
            resp = await client.get(f"/api/v1/reports/{job_id}", headers=_auth("analyst"))

    assert resp.status_code == 200
    assert resp.json()["status"] == "completed"
    assert resp.json()["download_url"] is not None


@pytest.mark.asyncio
async def test_cross_org_report_job_returns_404(client: AsyncClient):
    """Requesting a job from another org returns 404."""
    job_id = uuid4()
    from src.core.exceptions import NotFoundError

    with patch("src.services.report.get_report_job", new_callable=AsyncMock,
               side_effect=NotFoundError("Report job not found.")):
        with patch("src.core.dependencies.get_db") as mock_db:
            db_mock = AsyncMock()
            mock_db.return_value.__aenter__ = AsyncMock(return_value=db_mock)
            mock_db.return_value.__aexit__ = AsyncMock(return_value=False)
            resp = await client.get(f"/api/v1/reports/{job_id}", headers=_auth("analyst"))

    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_list_reports_requires_auth(client: AsyncClient):
    resp = await client.get("/api/v1/reports")
    assert resp.status_code == 401
