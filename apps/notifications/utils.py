from gourme_go.task_dispatch import dispatch_task

from .models import Notification
from .services import deliver_notification
from .tasks import deliver_notification_task


def create_notification(*, recipient, title, message, kind="system", order=None, channels=None):
    notification = Notification.objects.create(
        recipient=recipient,
        order=order,
        kind=kind,
        title=title,
        message=message,
    )
    dispatch_task(
        deliver_notification_task,
        notification.id,
        channels=channels,
        fallback=lambda notification_id, channels=None: deliver_notification(notification, channels=channels),
    )
    return notification
