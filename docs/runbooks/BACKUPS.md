# Backups And Restore Plan

## PostgreSQL Backups

- Run a daily logical backup with `pg_dump`.
- Store backups in an external bucket or managed object storage.
- Keep at least:
  - 7 daily backups
  - 4 weekly backups
  - 3 monthly backups

## Redis

- Redis should be treated as recoverable cache/queue state.
- Persist AOF or snapshotting only if business operations depend on queued jobs surviving restarts.

## Restore Process

1. Provision a clean PostgreSQL instance.
2. Create the target database and credentials.
3. Restore with `psql` using the latest valid dump.
4. Run `python manage.py migrate`.
5. Run smoke checks on `/healthz/`, `/readyz/`, auth, restaurant listing, order retrieval, and payment ops endpoints.

## Verification

- Test restore quarterly in a staging environment.
- Record backup timestamp, dump size, checksum, and restore result.
