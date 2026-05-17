import json
import uuid

from django.conf import settings
from django.utils.deprecation import MiddlewareMixin


class RequestIDMiddleware(MiddlewareMixin):
    header_name = "HTTP_X_REQUEST_ID"

    def process_request(self, request):
        request.request_id = request.META.get(self.header_name) or uuid.uuid4().hex

    def process_response(self, request, response):
        request_id = getattr(request, "request_id", "")
        if request_id:
            response["X-Request-ID"] = request_id
        return response


class AuditLogMiddleware(MiddlewareMixin):
    tracked_methods = {"POST", "PUT", "PATCH", "DELETE"}

    # ✅ PHASE 4.1: Path allowlist — only these high-value paths are audited.
    # Auth and cart paths are excluded because:
    #   1. They are called on every page load (request storm risk).
    #   2. They do not carry business-critical mutation data worth auditing.
    AUDIT_PATHS = [
        "/api/auth/me/",
        "/api/orders/",
        "/api/payments/",
        "/api/admin/",
        "/api/delivery/",
        "/api/restaurants/manage/",
    ]

    def should_audit(self, path: str) -> bool:
        """Return True only for paths that carry meaningful mutation data."""
        return any(path.startswith(p) for p in self.AUDIT_PATHS)

    def process_response(self, request, response):
        if request.method not in self.tracked_methods:
            return response

        # ✅ PHASE 4.2: Early return for non-audited paths.
        # This is checked BEFORE reading request.body, so there is zero
        # overhead (no decode, no JSON parse) for the excluded paths.
        if not self.should_audit(request.path):
            return response

        user = getattr(request, "user", None)
        if user is None or not user.is_authenticated:
            return response

        content_type = request.META.get("CONTENT_TYPE", "")
        request_body = ""
        if "application/json" in content_type:
            try:
                payload = json.loads(request.body.decode("utf-8") or "{}")
                request_body = json.dumps(payload)[:4000]
            except Exception:  # noqa: BLE001
                request_body = ""

        # ✅ PHASE 4.3: Async dispatch via Celery task.
        # The synchronous AuditLog.objects.create() has been replaced with
        # an async Celery task. On the request thread we only build a plain
        # dict (microseconds) and enqueue it. The actual DB write happens in
        # a worker process independently of the HTTP response cycle.
        #
        # Fallback: if BACKGROUND_JOBS_ENABLED is False (no Celery in dev),
        # task_dispatch.dispatch_task falls back to task.apply() which runs
        # the task synchronously — preserving full audit coverage in dev.
        audit_payload = {
            "user_id": user.pk,
            "method": request.method,
            "path": request.path,
            "status_code": response.status_code,
            "request_id": getattr(request, "request_id", ""),
            "ip_address": request.META.get("REMOTE_ADDR", ""),
            "request_body": request_body,
        }

        try:
            from gourme_go.task_dispatch import dispatch_task
            from gourme_go.tasks import create_audit_log
            dispatch_task(create_audit_log, audit_payload)
        except Exception:  # noqa: BLE001
            # If task dispatch fails entirely (e.g. Redis is down), fall back
            # to a direct synchronous write so no audit entry is lost.
            try:
                from apps.analytics.models import AuditLog
                AuditLog.objects.create(
                    user=user,
                    method=request.method,
                    path=request.path,
                    status_code=response.status_code,
                    request_id=getattr(request, "request_id", ""),
                    ip_address=request.META.get("REMOTE_ADDR", ""),
                    request_body=request_body,
                )
            except Exception:  # noqa: BLE001
                pass

        return response
