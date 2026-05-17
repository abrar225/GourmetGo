# Monitoring And Alerting

## Core Operational Signals

- payment webhook failures in the last 24 hours
- failed and pending refunds
- failed and pending notification deliveries
- settlement sync freshness
- audit log volume in the last 24 hours

## Endpoints

- `/healthz/` for liveness
- `/readyz/` for dependency readiness
- `/ops/metrics/` for operator metrics
- `/ops/alerts/` for active alert conditions

## Alert Threshold Configuration

Configure these env vars per environment:

- `OPS_FAILED_REFUND_ALERT_THRESHOLD`
- `OPS_FAILED_NOTIFICATION_ALERT_THRESHOLD`
- `OPS_FAILED_WEBHOOK_ALERT_THRESHOLD`
- `OPS_SETTLEMENT_SYNC_MAX_AGE_MINUTES`

## Delivery

- application exceptions use Django `mail_admins` in production
- operator dashboards can poll `/ops/alerts/` for active incidents
- scheduled operational reviews should include settlement freshness and failed delivery counts
