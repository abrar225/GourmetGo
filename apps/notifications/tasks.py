from celery import shared_task

from .models import Notification, NotificationDelivery
from .services import attempt_delivery, deliver_notification


@shared_task(name="apps.notifications.tasks.deliver_notification_task")
def deliver_notification_task(notification_id, channels=None):
    notification = Notification.objects.filter(pk=notification_id).first()
    if notification is None:
        return {"status": "missing"}

    deliver_notification(notification, channels=channels)
    return {"status": "delivered", "notification_id": notification_id}


@shared_task(name="apps.notifications.tasks.retry_failed_notification_deliveries_task")
def retry_failed_notification_deliveries_task(limit=100):
    deliveries = NotificationDelivery.objects.filter(
        status__in=[NotificationDelivery.Status.FAILED, NotificationDelivery.Status.PENDING]
    ).select_related("notification", "notification__recipient")[:limit]

    retried = 0
    failed = 0
    for delivery in deliveries:
        try:
            attempt_delivery(delivery.notification, delivery.channel)
            retried += 1
        except Exception:  # noqa: BLE001
            failed += 1

    return {"retried": retried, "failed": failed}
