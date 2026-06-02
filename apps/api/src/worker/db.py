"""Worker-local DB session factory.

Celery tasks call asyncio.run(), creating a new event loop per task.
Using the module-level AsyncSessionFactory (which holds a connection pool
tied to the startup loop) across different loops raises:
  "Future attached to a different loop"

Fix: create a fresh engine + session factory inside each task's event loop.
"""

from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from src.config import settings


def make_worker_session() -> async_sessionmaker[AsyncSession]:
    """Return a new session factory bound to the calling thread's current event loop."""
    engine = create_async_engine(
        settings.DATABASE_URL,
        pool_pre_ping=True,
        pool_size=2,
        max_overflow=2,
    )
    return async_sessionmaker(engine, expire_on_commit=False, autoflush=False)
