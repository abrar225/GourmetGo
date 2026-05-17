# Deployment Rollout Validation

## Before Traffic Shift

1. Apply database migrations.
2. Collect static files.
3. Start the web, worker, and beat processes.
4. Confirm `/healthz/` and `/readyz/` return `200`.

## Smoke Validation

Run the built-in rollout validator after each deployment:

```bash
python manage.py validate_rollout
```

This validates:

- health and readiness endpoints
- API schema availability
- versioned public API routing
- protected operator metrics and alerts endpoints

## Operator Endpoints

- `/ops/metrics/`
- `/ops/alerts/`

Access them with:

- an authenticated admin account, or
- the `X-Ops-Token` header when `OPS_API_TOKEN` is configured

## Rollback Trigger Examples

Rollback or stop traffic shift when any of these happens:

- readiness returns `503`
- rollout validation fails
- payment webhook failures exceed the alert threshold
- failed notification deliveries spike and do not recover after retries
- settlement sync becomes stale
