#!/usr/bin/env bash
# backup.sh — pg_dump snapshot for ORKA. Run before any destructive migration.
# Usage: ./scripts/backup.sh [label]
# Output: ./backups/<timestamp>-<label>.sql

set -euo pipefail

LABEL="${1:-manual}"
TIMESTAMP=$(date +"%Y%m%d_%H%M%S")
BACKUP_DIR="$(dirname "$0")/../backups"
OUTFILE="${BACKUP_DIR}/${TIMESTAMP}-${LABEL}.sql"

mkdir -p "$BACKUP_DIR"

# Read DB URL from environment (or .env if sourced)
DB_URL="${DATABASE_URL:-postgresql://orka:orka_local_dev@localhost:5432/orka}"

echo "==> Creating backup: ${OUTFILE}"
pg_dump "$DB_URL" > "$OUTFILE"
echo "==> Backup complete: $(du -sh "$OUTFILE" | cut -f1)"

# Keep only the 20 most recent backups to avoid disk bloat
BACKUP_COUNT=$(ls -1 "$BACKUP_DIR"/*.sql 2>/dev/null | wc -l)
if [ "$BACKUP_COUNT" -gt 20 ]; then
    ls -1t "$BACKUP_DIR"/*.sql | tail -n +21 | xargs rm -f
    echo "==> Pruned old backups (kept 20 most recent)"
fi
