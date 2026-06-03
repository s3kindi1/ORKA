#!/usr/bin/env bash
# test-restore.sh — prove that a backup is actually recoverable (CLAUDE.md §8).
#
# Dumps the live DB, restores it into a disposable database on the same server,
# verifies row counts match for key tables, then drops the disposable DB.
# Non-destructive to the source database. Exit 0 = restore verified.
#
# Runs through the docker-compose `db` container so the pg_dump/psql versions
# match the server (avoids host/server version-skew GUC errors). For a managed
# instance (Cloud SQL), run the equivalent against a restored clone instead.
#
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
COMPOSE="${HERE}/../docker-compose.yml"
DB_USER="${POSTGRES_USER:-orka}"
SRC_DB="${POSTGRES_DB:-orka}"
TEST_DB="orka_restore_verify_$$"
DUMP="$(mktemp -t orka_restore.XXXXXX.sql)"
DC=(docker compose -f "$COMPOSE" exec -T db)
TABLES=(organizations users memberships campaigns budgets notifications calendar_events media_plans dashboards)

cleanup() {
    "${DC[@]}" psql -U "$DB_USER" -d postgres -q -c "DROP DATABASE IF EXISTS ${TEST_DB}" >/dev/null 2>&1 || true
    rm -f "$DUMP"
}
trap cleanup EXIT

echo "==> 1/4 Dumping source database '${SRC_DB}'…"
"${DC[@]}" pg_dump -U "$DB_USER" -d "$SRC_DB" > "$DUMP"
echo "    dump size: $(du -sh "$DUMP" | cut -f1)"

echo "==> 2/4 Creating disposable restore target '${TEST_DB}'…"
"${DC[@]}" psql -U "$DB_USER" -d postgres -q -c "CREATE DATABASE ${TEST_DB} OWNER ${DB_USER}"

echo "==> 3/4 Restoring into '${TEST_DB}'…"
"${DC[@]}" psql -U "$DB_USER" -d "$TEST_DB" -v ON_ERROR_STOP=1 -q < "$DUMP" >/dev/null

echo "==> 4/4 Verifying row counts…"
FAIL=0
for t in "${TABLES[@]}"; do
    src=$("${DC[@]}" psql -U "$DB_USER" -d "$SRC_DB"  -tAc "SELECT count(*) FROM ${t}" 2>/dev/null | tr -d '[:space:]' || echo ERR)
    dst=$("${DC[@]}" psql -U "$DB_USER" -d "$TEST_DB" -tAc "SELECT count(*) FROM ${t}" 2>/dev/null | tr -d '[:space:]' || echo ERR)
    if [ "$src" = "$dst" ] && [ "$src" != "ERR" ]; then
        printf "    %-18s %s rows  ✓\n" "$t" "$src"
    else
        printf "    %-18s src=%s dst=%s  ✗\n" "$t" "$src" "$dst"
        FAIL=1
    fi
done

echo ""
if [ "$FAIL" -eq 0 ]; then
    echo "✅ RESTORE TEST PASSED — backup is recoverable."
else
    echo "❌ RESTORE TEST FAILED — counts did not match."
    exit 1
fi
