#!/usr/bin/env bash
# Shared helpers for ORKA backup/restore scripts.

# Normalise a SQLAlchemy-style URL (postgresql+asyncpg://…) into a libpq URL
# (postgresql://…) that pg_dump / psql / pg_restore understand.
normalise_db_url() {
    local url="${1:-${DATABASE_URL:-postgresql://orka:orka_local_dev_2026@localhost:5432/orka}}"
    echo "$url" | sed -E 's#^postgresql\+[a-z0-9]+://#postgresql://#'
}

# Extract the database name from a libpq URL.
db_name_from_url() {
    echo "$1" | sed -E 's#^.*/([^/?]+)(\?.*)?$#\1#'
}

# Swap the database name in a libpq URL (used to target a throwaway test DB).
with_db_name() {
    local url="$1" newdb="$2"
    echo "$url" | sed -E "s#/[^/?]+(\?.*)?\$#/${newdb}\1#"
}
