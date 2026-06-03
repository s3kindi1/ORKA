#!/usr/bin/env bash
# restore.sh — restore an ORKA pg_dump snapshot into the database.
#
# DESTRUCTIVE: this overwrites the target database. A safety snapshot of the
# current state is taken first. Usage:
#   ./scripts/restore.sh ./backups/<file>.sql            # restore into $DATABASE_URL
#   ./scripts/restore.sh ./backups/<file>.sql <db_url>   # restore into an explicit URL
#
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
# shellcheck source=/dev/null
source "${HERE}/lib.sh"

BACKUP_FILE="${1:?Usage: restore.sh <backup.sql> [db_url]}"
DB_URL="$(normalise_db_url "${2:-}")"
DB_NAME="$(db_name_from_url "$DB_URL")"

[ -f "$BACKUP_FILE" ] || { echo "ERROR: backup file not found: $BACKUP_FILE"; exit 1; }

echo "==> Target database: ${DB_NAME}"
echo "==> Restore source : ${BACKUP_FILE}"
read -r -p "This OVERWRITES '${DB_NAME}'. Type the db name to confirm: " CONFIRM
[ "$CONFIRM" = "$DB_NAME" ] || { echo "Aborted."; exit 1; }

# Safety snapshot of current state before clobbering it.
echo "==> Taking a safety snapshot first…"
"${HERE}/backup.sh" "pre-restore" || echo "   (safety snapshot skipped)"

echo "==> Restoring…"
psql "$DB_URL" -v ON_ERROR_STOP=1 < "$BACKUP_FILE"
echo "==> Restore complete into '${DB_NAME}'."
