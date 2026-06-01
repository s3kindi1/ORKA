-- PostgreSQL initialisation script.
-- Runs once when the DB container is first created.
-- Extensions are also applied by Alembic migration 0001;
-- this script ensures they exist before the API starts.

CREATE EXTENSION IF NOT EXISTS citext;
CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS pg_trgm;
