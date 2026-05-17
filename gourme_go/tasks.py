"""
gourme_go/tasks.py

Core Celery tasks for the gourme_go package.
Currently handles async audit log writes offloaded from AuditLogMiddleware.
"""
import logging

from celery import shared_task

logger = logging.getLogger(__name__)


@shared_task(
    name="gourme_go.tasks.create_audit_log",
    # Do not retry — audit logs are best-effort; a failed write should not
    # block request processing or fill Celery's retry queue.
    max_retries=0,
    ignore_result=True,
)
def create_audit_log(payload: dict) -> None:
    """
    Asynchronously persist an audit log entry.

    This task is dispatched by AuditLogMiddleware instead of doing a
    synchronous DB write on the request thread. Offloading to Celery means:
      - The HTTP response is returned to the client immediately.
      - DB write latency does not compound under high-frequency request loops.
      - Failed writes are logged and discarded, not retried indefinitely.

    Args:
        payload: Dict with keys matching AuditLog model fields:
            user_id, method, path, status_code, request_id,
            ip_address, request_body.
    """
    try:
        from django.contrib.auth import get_user_model
        from apps.analytics.models import AuditLog

        User = get_user_model()
        user = User.objects.filter(pk=payload.get("user_id")).first()
        if user is None:
            return

        AuditLog.objects.create(
            user=user,
            method=payload.get("method", ""),
            path=payload.get("path", ""),
            status_code=payload.get("status_code", 0),
            request_id=payload.get("request_id", ""),
            ip_address=payload.get("ip_address", ""),
            request_body=payload.get("request_body", ""),
        )
    except Exception as exc:  # noqa: BLE001
        logger.warning("Audit log task failed (non-critical): %s", exc)
