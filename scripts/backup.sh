#!/usr/bin/env bash
# backup.sh — pg_dump snapshot for ORKA. Run before any destructive migration.
# Usage: ./scripts/backup.sh [label]
# Output: ./backups/<timestamp>-<label>.sql

set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
# shellcheck source=/dev/null
source "${HERE}/lib.sh"

LABEL="${1:-manual}"
TIMESTAMP=$(date +"%Y%m%d_%H%M%S")
BACKUP_DIR="${HERE}/../backups"
OUTFILE="${BACKUP_DIR}/${TIMESTAMP}-${LABEL}.sql"

mkdir -p "$BACKUP_DIR"

# Normalise the SQLAlchemy URL (postgresql+asyncpg://…) into a libpq URL.
DB_URL="$(normalise_db_url "${DATABASE_URL:-}")"

echo "==> Creating backup: ${OUTFILE}"
# Prefer the docker `db` container's pg_dump (version-matched); fall back to host.
if docker compose -f "${HERE}/../docker-compose.yml" exec -T db true >/dev/null 2>&1; then
    docker compose -f "${HERE}/../docker-compose.yml" exec -T db \
        pg_dump -U "${POSTGRES_USER:-orka}" -d "${POSTGRES_DB:-orka}" > "$OUTFILE"
else
    pg_dump "$DB_URL" > "$OUTFILE"
fi
echo "==> Backup complete: $(du -sh "$OUTFILE" | cut -f1)"

# Keep only the 20 most recent backups to avoid disk bloat
BACKUP_COUNT=$(ls -1 "$BACKUP_DIR"/*.sql 2>/dev/null | wc -l)
if [ "$BACKUP_COUNT" -gt 20 ]; then
    ls -1t "$BACKUP_DIR"/*.sql | tail -n +21 | xargs rm -f
    echo "==> Pruned old backups (kept 20 most recent)"
fi
