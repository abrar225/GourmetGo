import json
import uuid

from django.core.management.base import BaseCommand, CommandError
from django.test import Client
from django.test.utils import override_settings
from django.urls import reverse


class Command(BaseCommand):
    help = "Run post-deploy smoke validation against the current Django app."

    def handle(self, *args, **options):
        client = Client()
        checks = []

        def run_check(name, path, *, auth_client=None, headers=None):
            active_client = auth_client or client
            response = active_client.get(path, **(headers or {}))
            checks.append(
                {
                    "name": name,
                    "path": path,
                    "status_code": response.status_code,
                    "ok": response.status_code < 400,
                }
            )

        with override_settings(DEBUG=False):
            run_check("healthz", reverse("healthz"))
            run_check("readyz", reverse("readyz"))
            run_check("api_schema", reverse("api-schema"))
            run_check("restaurants", "/api/restaurants/")

            ops_token = uuid.uuid4().hex
            with override_settings(OPS_API_TOKEN=ops_token):
                run_check("ops_metrics", reverse("ops-metrics"), headers={"HTTP_X_OPS_TOKEN": ops_token})
                run_check("ops_alerts", reverse("ops-alerts"), headers={"HTTP_X_OPS_TOKEN": ops_token})

        failed_checks = [check for check in checks if not check["ok"]]
        payload = {
            "ok": not failed_checks,
            "checks": checks,
        }
        self.stdout.write(json.dumps(payload, indent=2))

        if failed_checks:
            raise CommandError("Deployment rollout validation failed.")
