#!/bin/sh
set -e

: "${DATABASE_URL:?DATABASE_URL is required}"
: "${BACKUP_FILE:?BACKUP_FILE is required}"

psql "$DATABASE_URL" < "$BACKUP_FILE"
echo "Restore completed from $BACKUP_FILE"
