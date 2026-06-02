"""Shared test fixtures for Phase 1.

Tests use the ASGI transport (no live DB required for unit/integration tests
that mock the DB layer). Tests that need a real DB are marked @pytest.mark.db.
"""

import pytest
from httpx import ASGITransport, AsyncClient
from unittest.mock import AsyncMock, patch

from src.main import app
from src.config import settings


@pytest.fixture(autouse=True)
def _patch_jwt_keys(monkeypatch):
    """Inject test RS256 keypair so JWT tests work without real keys configured."""
    from cryptography.hazmat.primitives import serialization
    from cryptography.hazmat.primitives.asymmetric import rsa
    from cryptography.hazmat.backends import default_backend

    private_key = rsa.generate_private_key(
        public_exponent=65537, key_size=2048, backend=default_backend()
    )
    private_pem = private_key.private_bytes(
        encoding=serialization.Encoding.PEM,
        format=serialization.PrivateFormat.TraditionalOpenSSL,
        encryption_algorithm=serialization.NoEncryption(),
    ).decode()
    public_pem = private_key.public_key().public_bytes(
        encoding=serialization.Encoding.PEM,
        format=serialization.PublicFormat.SubjectPublicKeyInfo,
    ).decode()

    monkeypatch.setattr(settings, "JWT_PRIVATE_KEY", private_pem)
    monkeypatch.setattr(settings, "JWT_PUBLIC_KEY", public_pem)


@pytest.fixture(autouse=True)
def override_db_dependency():
    """Override FastAPI DB dependencies for all tests — no real Postgres needed.

    Uses app.dependency_overrides so the mock is resolved at request time
    (not at import time), avoiding the patch-target problem with Depends().
    """
    from unittest.mock import MagicMock
    from src.core.dependencies import get_db, get_db_with_rls

    async def _mock_db():
        db = AsyncMock()
        db.execute = AsyncMock(
            return_value=AsyncMock(
                scalar_one_or_none=MagicMock(return_value=None),
                scalars=MagicMock(return_value=AsyncMock(all=MagicMock(return_value=[]))),
            )
        )
        db.flush = AsyncMock()
        db.commit = AsyncMock()
        db.add = MagicMock()
        yield db

    app.dependency_overrides[get_db] = _mock_db
    app.dependency_overrides[get_db_with_rls] = _mock_db
    yield
    app.dependency_overrides.clear()


@pytest.fixture
async def client() -> AsyncClient:
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as ac:
        yield ac


# ── Factories ──────────────────────────────────────────────────────────

def make_access_token(user_id, org_id, role="org_admin"):
    from uuid import UUID
    from src.core.security import create_access_token
    from src.models.membership import UserRole
    return create_access_token(
        UUID(str(user_id)), UUID(str(org_id)), role
    )
