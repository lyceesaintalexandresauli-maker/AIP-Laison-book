#!/usr/bin/env bash
# Restore a Supabase PostgreSQL backup: ./scripts/restore.sh backups/iap_2026-11-17_0200.sql.gz
set -euo pipefail
[ $# -eq 1 ] || { echo "usage: $0 backup.sql.gz"; exit 1; }
[ -f "$1" ] || { echo "backup file not found: $1" >&2; exit 1; }
backup_file=$1
case "$backup_file" in /*) ;; *) backup_file="$PWD/$backup_file" ;; esac
cd "$(dirname "$0")/.."
[[ -f .env ]] || { echo "Create the root .env file first." >&2; exit 1; }
set -a; . ./.env; set +a
if [[ -z "${SUPABASE_DB_URL:-}" ]]; then
  echo "Set SUPABASE_DB_URL in the root .env to the Supabase PostgreSQL connection string." >&2
  exit 1
fi
command -v psql >/dev/null || { echo "Install PostgreSQL client tools (psql)." >&2; exit 1; }
read -r -p "This replaces ALL current data. Type YES to continue: " a; [ "$a" = YES ] || exit 1
gunzip -c "$backup_file" | psql --set ON_ERROR_STOP=1 "$SUPABASE_DB_URL"
echo "Restored from $backup_file"
