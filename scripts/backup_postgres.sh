#!/bin/sh
set -e

: "${DATABASE_URL:?DATABASE_URL is required}"
: "${BACKUP_PATH:=backups/gourmego_$(date +%Y%m%d_%H%M%S).sql}"

mkdir -p "$(dirname "$BACKUP_PATH")"
pg_dump "$DATABASE_URL" > "$BACKUP_PATH"
echo "Backup written to $BACKUP_PATH"
