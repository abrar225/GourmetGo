import secrets

from django.conf import settings
from django.core.cache import cache
from django.db import connections
from django.http import JsonResponse
from django.views import View
from rest_framework import permissions
from rest_framework.exceptions import PermissionDenied
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.analytics.services import build_ops_alerts, build_ops_snapshot
from gourme_go.throttles import OpsThrottle


class HealthCheckView(View):
    http_method_names = ["get"]

    def get(self, request, *args, **kwargs):
        return JsonResponse({"status": "ok", "service": "gourme_go"})


class ReadinessCheckView(View):
    http_method_names = ["get"]

    def get(self, request, *args, **kwargs):
        db_ready = True
        cache_ready = True

        try:
            with connections["default"].cursor() as cursor:
                cursor.execute("SELECT 1")
                cursor.fetchone()
        except Exception:  # noqa: BLE001
            db_ready = False

        try:
            cache.set("healthcheck", "ok", timeout=5)
            cache_ready = cache.get("healthcheck") == "ok"
        except Exception:  # noqa: BLE001
            cache_ready = False

        status_code = 200 if db_ready and cache_ready else 503
        return JsonResponse(
            {
                "status": "ok" if status_code == 200 else "degraded",
                "checks": {
                    "database": db_ready,
                    "cache": cache_ready,
                },
            },
            status=status_code,
        )


class OpsAccessPermission(permissions.BasePermission):
    def has_permission(self, request, view):
        configured_token = getattr(settings, "OPS_API_TOKEN", "")
        provided_token = request.META.get("HTTP_X_OPS_TOKEN", "")
        if configured_token and provided_token and secrets.compare_digest(configured_token, provided_token):
            return True

        user = getattr(request, "user", None)
        admin_role = getattr(getattr(user, "Role", None), "ADMIN", "admin")
        if user and user.is_authenticated and (
            getattr(user, "is_staff", False)
            or getattr(user, "is_superuser", False)
            or getattr(user, "role", "") == admin_role
        ):
            return True

        return False


class OpsMetricsView(APIView):
    permission_classes = [OpsAccessPermission]
    throttle_classes = [OpsThrottle]

    def get(self, request, *args, **kwargs):
        return Response(build_ops_snapshot())


class OpsAlertsView(APIView):
    permission_classes = [OpsAccessPermission]
    throttle_classes = [OpsThrottle]

    def get(self, request, *args, **kwargs):
        snapshot = build_ops_snapshot()
        return Response(
            {
                "generated_at": snapshot["generated_at"],
                "alerts": build_ops_alerts(snapshot),
            }
        )
