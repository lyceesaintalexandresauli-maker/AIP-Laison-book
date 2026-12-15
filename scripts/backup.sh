#!/usr/bin/env bash
# Daily Supabase PostgreSQL backup. Keeps the last 14 files in ./backups.
# Set SUPABASE_DB_URL in the root .env and install PostgreSQL client tools.
set -euo pipefail
cd "$(dirname "$0")/.."
[[ -f .env ]] || { echo "Create the root .env file first." >&2; exit 1; }
set -a; . ./.env; set +a
if [[ -z "${SUPABASE_DB_URL:-}" ]]; then
  echo "Set SUPABASE_DB_URL in the root .env to the Supabase PostgreSQL connection string." >&2
  exit 1
fi
command -v pg_dump >/dev/null || { echo "Install PostgreSQL client tools (pg_dump)." >&2; exit 1; }
mkdir -p backups
f="backups/iap_$(date +%F_%H%M).sql.gz"
pg_dump --clean --if-exists --no-owner --no-acl "$SUPABASE_DB_URL" | gzip > "$f"
ls -1t backups/iap_*.sql.gz | tail -n +15 | xargs -r rm --
echo "Backup written: $f ($(du -h "$f" | cut -f1))"
