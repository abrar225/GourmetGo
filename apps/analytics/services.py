from datetime import timedelta

from django.conf import settings
from django.utils import timezone

from apps.notifications.models import NotificationDelivery
from apps.payments.models import PaymentWebhookEvent, Refund, Settlement

from .models import AuditLog


def build_ops_snapshot():
    now = timezone.now()
    recent_window_start = now - timedelta(hours=24)
    settlement_cutoff = now - timedelta(
        minutes=getattr(settings, "OPS_SETTLEMENT_SYNC_MAX_AGE_MINUTES", 180)
    )
    latest_settlement = Settlement.objects.order_by("-updated_at").first()

    latest_settlement_synced_at = latest_settlement.updated_at if latest_settlement else None
    settlement_is_stale = latest_settlement_synced_at is None or latest_settlement_synced_at < settlement_cutoff

    return {
        "generated_at": now.isoformat(),
        "background_jobs_enabled": settings.BACKGROUND_JOBS_ENABLED,
        "payments": {
            "failed_refunds": Refund.objects.filter(status=Refund.Status.FAILED).count(),
            "pending_refunds": Refund.objects.filter(status=Refund.Status.PENDING).count(),
            "failed_webhooks_24h": PaymentWebhookEvent.objects.filter(
                status=PaymentWebhookEvent.Status.FAILED,
                created_at__gte=recent_window_start,
            ).count(),
            "received_webhooks_24h": PaymentWebhookEvent.objects.filter(
                created_at__gte=recent_window_start,
            ).count(),
            "latest_settlement_sync_at": (
                latest_settlement_synced_at.isoformat() if latest_settlement_synced_at else None
            ),
            "latest_settlement_is_stale": settlement_is_stale,
        },
        "notifications": {
            "failed_deliveries": NotificationDelivery.objects.filter(
                status=NotificationDelivery.Status.FAILED
            ).count(),
            "pending_deliveries": NotificationDelivery.objects.filter(
                status=NotificationDelivery.Status.PENDING
            ).count(),
            "sent_deliveries_24h": NotificationDelivery.objects.filter(
                status=NotificationDelivery.Status.SENT,
                sent_at__gte=recent_window_start,
            ).count(),
        },
        "security": {
            "audit_logs_24h": AuditLog.objects.filter(created_at__gte=recent_window_start).count(),
        },
    }


def build_ops_alerts(snapshot=None):
    snapshot = snapshot or build_ops_snapshot()
    alerts = []

    failed_refunds = snapshot["payments"]["failed_refunds"]
    if failed_refunds >= getattr(settings, "OPS_FAILED_REFUND_ALERT_THRESHOLD", 3):
        alerts.append(
            {
                "code": "failed_refunds",
                "severity": "high",
                "message": f"{failed_refunds} refunds are currently failed and need operator attention.",
            }
        )

    failed_deliveries = snapshot["notifications"]["failed_deliveries"]
    if failed_deliveries >= getattr(settings, "OPS_FAILED_NOTIFICATION_ALERT_THRESHOLD", 10):
        alerts.append(
            {
                "code": "failed_notifications",
                "severity": "high",
                "message": (
                    f"{failed_deliveries} notification deliveries are failed and should be retried or investigated."
                ),
            }
        )

    failed_webhooks = snapshot["payments"]["failed_webhooks_24h"]
    if failed_webhooks >= getattr(settings, "OPS_FAILED_WEBHOOK_ALERT_THRESHOLD", 5):
        alerts.append(
            {
                "code": "failed_webhooks",
                "severity": "critical",
                "message": f"{failed_webhooks} payment webhooks failed in the last 24 hours.",
            }
        )

    if snapshot["payments"]["latest_settlement_is_stale"]:
        alerts.append(
            {
                "code": "settlement_sync_stale",
                "severity": "medium",
                "message": "Settlement reconciliation is stale or has not run yet.",
            }
        )

    if not snapshot["background_jobs_enabled"]:
        alerts.append(
            {
                "code": "background_jobs_disabled",
                "severity": "medium",
                "message": "Background jobs are disabled, so retries and async fanout are running inline.",
            }
        )

    return alerts
