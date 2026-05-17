import json
from datetime import timedelta
from decimal import Decimal
from io import StringIO

from django.core.management import call_command
from django.test import override_settings
from django.urls import reverse
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APITestCase

from apps.accounts.models import User
from apps.notifications.models import Notification, NotificationDelivery
from apps.orders.models import Order
from apps.payments.models import Payment, PaymentWebhookEvent, Refund, Settlement
from apps.restaurants.models import Restaurant

from .models import AuditLog


class AuditLogTests(APITestCase):
    def test_authenticated_mutation_creates_audit_log(self):
        user = User.objects.create_user(email="audit@example.com", password="StrongPassword123!")
        self.client.force_authenticate(user=user)

        response = self.client.patch(
            reverse("accounts:me"),
            {"first_name": "Audit"},
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(AuditLog.objects.count(), 1)
        self.assertEqual(AuditLog.objects.first().path, "/api/auth/me/")


class OpsSurfaceTests(APITestCase):
    def setUp(self):
        self.admin_user = User.objects.create_user(
            email="ops-admin@example.com",
            password="StrongPassword123!",
            role=User.Role.ADMIN,
            is_staff=True,
        )
        self.customer = User.objects.create_user(email="ops-customer@example.com", password="StrongPassword123!")
        self.owner = User.objects.create_user(
            email="ops-owner@example.com",
            password="StrongPassword123!",
            role=User.Role.RESTAURANT_OWNER,
        )
        self.restaurant = Restaurant.objects.create(
            owner=self.owner,
            name="Ops Kitchen",
            description="Ops validation restaurant",
            address="90 Reliability Road",
        )
        self.address = self.customer.addresses.create(
            label="Home",
            recipient_name="Ops Customer",
            phone_number="+910000000001",
            line_1="90 Reliability Road",
            city="Mumbai",
            state="MH",
            postal_code="400001",
            is_default=True,
        )
        self.order = Order.objects.create(
            user=self.customer,
            restaurant=self.restaurant,
            delivery_address=self.address,
            delivery_address_text="Ops Customer, +910000000001, 90 Reliability Road, Mumbai, MH, 400001",
            status=Order.Status.CANCELLED,
            subtotal=Decimal("299.00"),
            total=Decimal("299.00"),
        )
        self.payment = Payment.objects.create(
            order=self.order,
            amount=self.order.total,
            provider=Payment.Provider.RAZORPAY,
            status=Payment.Status.REFUND_PENDING,
            transaction_reference="ops_pay_123",
            provider_order_id="order_ops_123",
            provider_payment_id="pay_ops_123",
        )
        self.notification = Notification.objects.create(
            recipient=self.customer,
            order=self.order,
            kind="order_update",
            title="Ops notification",
            message="Ops notification body",
        )

    def test_ops_endpoints_require_admin_or_token(self):
        response = self.client.get(reverse("ops-metrics"))

        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_admin_can_read_ops_metrics(self):
        self.client.force_authenticate(user=self.admin_user)

        response = self.client.get(reverse("ops-metrics"))

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertIn("payments", response.data)
        self.assertIn("notifications", response.data)
        self.assertIn("security", response.data)

    @override_settings(
        OPS_API_TOKEN="ops-secret",
        OPS_FAILED_REFUND_ALERT_THRESHOLD=1,
        OPS_FAILED_NOTIFICATION_ALERT_THRESHOLD=1,
        OPS_FAILED_WEBHOOK_ALERT_THRESHOLD=1,
        OPS_SETTLEMENT_SYNC_MAX_AGE_MINUTES=5,
        BACKGROUND_JOBS_ENABLED=False,
    )
    def test_token_client_can_read_active_ops_alerts(self):
        Refund.objects.create(
            payment=self.payment,
            amount=self.payment.amount,
            status=Refund.Status.FAILED,
            reason="ops_test",
            provider_refund_id="rfnd_ops_123",
        )
        NotificationDelivery.objects.create(
            notification=self.notification,
            channel=NotificationDelivery.Channel.EMAIL,
            status=NotificationDelivery.Status.FAILED,
            destination=self.customer.email,
        )
        PaymentWebhookEvent.objects.create(
            event_type="payment.failed",
            idempotency_key="ops-webhook-1",
            status=PaymentWebhookEvent.Status.FAILED,
            payload={"event": "payment.failed"},
        )
        settlement = Settlement.objects.create(
            provider_settlement_id="setl_ops_123",
            status="processed",
            amount=Decimal("100.00"),
        )
        Settlement.objects.filter(pk=settlement.pk).update(updated_at=timezone.now() - timedelta(hours=8))

        response = self.client.get(reverse("ops-alerts"), HTTP_X_OPS_TOKEN="ops-secret")

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        alert_codes = {alert["code"] for alert in response.data["alerts"]}
        self.assertIn("failed_refunds", alert_codes)
        self.assertIn("failed_notifications", alert_codes)
        self.assertIn("failed_webhooks", alert_codes)
        self.assertIn("settlement_sync_stale", alert_codes)
        self.assertIn("background_jobs_disabled", alert_codes)

    def test_validate_rollout_command_passes(self):
        stdout = StringIO()

        call_command("validate_rollout", stdout=stdout)

        payload = json.loads(stdout.getvalue())
        self.assertTrue(payload["ok"])
        self.assertTrue(all(check["ok"] for check in payload["checks"]))
