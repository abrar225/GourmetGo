from datetime import timedelta

from celery import shared_task
from django.utils import timezone

from .models import Refund
from .services import retry_refund, sync_recent_razorpay_settlements, sync_settlement_reconciliation


@shared_task(name="apps.payments.tasks.retry_failed_refunds_task")
def retry_failed_refunds_task(limit=50):
    refunds = Refund.objects.filter(status=Refund.Status.FAILED).select_related("payment", "payment__order")[:limit]
    retried = 0
    failed = 0

    for refund in refunds:
        try:
            retry_refund(refund)
            retried += 1
        except Exception:  # noqa: BLE001
            failed += 1

    return {"retried": retried, "failed": failed}


@shared_task(name="apps.payments.tasks.sync_recent_settlements_task")
def sync_recent_settlements_task(count=50):
    settlements = sync_recent_razorpay_settlements(count=count)

    now = timezone.localdate()
    previous_day = now - timedelta(days=1)
    recon_entries = sync_settlement_reconciliation(
        year=previous_day.year,
        month=previous_day.month,
        day=previous_day.day,
        count=count,
    )

    return {
        "settlements_synced": len(settlements),
        "reconciliation_entries_synced": len(recon_entries),
    }
