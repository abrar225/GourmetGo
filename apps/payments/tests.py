import hmac
import json
from decimal import Decimal
from hashlib import sha256
from unittest.mock import patch

from django.urls import reverse
from django.test import override_settings
from rest_framework import status
from rest_framework.test import APITestCase

from apps.accounts.models import User
from apps.notifications.models import Notification
from apps.orders.models import Order
from apps.restaurants.models import Restaurant

from .models import Payment, PaymentWebhookEvent, Refund, Settlement, SettlementReconEntry


class PaymentAPITests(APITestCase):
    def setUp(self):
        self.user = User.objects.create_user(email="payments@example.com", password="StrongPassword123!")
        self.client.force_authenticate(user=self.user)
        self.owner = User.objects.create_user(
            email="payment-owner@example.com",
            password="StrongPassword123!",
            role=User.Role.RESTAURANT_OWNER,
        )
        self.admin = User.objects.create_user(
            email="payment-admin@example.com",
            password="StrongPassword123!",
            role=User.Role.ADMIN,
        )
        self.restaurant = Restaurant.objects.create(
            owner=self.owner,
            name="Payment Place",
            description="Test restaurant",
            address="77 Billing Road",
        )
        self.address = self.user.addresses.create(
            label="Home",
            recipient_name="Payments User",
            phone_number="+910000000000",
            line_1="77 Billing Road",
            city="Mumbai",
            state="MH",
            postal_code="400001",
            is_default=True,
        )
        self.order = Order.objects.create(
            user=self.user,
            restaurant=self.restaurant,
            delivery_address=self.address,
            delivery_address_text="Payments User, +910000000000, 77 Billing Road, Mumbai, MH, 400001",
            status=Order.Status.PENDING_PAYMENT,
            subtotal=Decimal("549.00"),
            total=Decimal("549.00"),
        )

    @patch("apps.payments.views.create_razorpay_order")
    def test_user_can_create_razorpay_order_for_payment(self, mock_create_razorpay_order):
        mock_create_razorpay_order.return_value = {
            "id": "order_test_123",
            "amount": 54900,
            "currency": "INR",
        }

        response = self.client.post(reverse("payments:create-order", args=[self.order.id]), format="json")

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(response.data["razorpay_order_id"], "order_test_123")
        self.assertEqual(Payment.objects.count(), 1)
        self.assertEqual(Payment.objects.first().provider, Payment.Provider.RAZORPAY)

    @patch("apps.payments.views.verify_razorpay_signature")
    @patch("apps.payments.views.create_razorpay_order")
    def test_user_can_verify_payment_for_order(self, mock_create_razorpay_order, mock_verify_signature):
        mock_create_razorpay_order.return_value = {
            "id": "order_test_123",
            "amount": 54900,
            "currency": "INR",
        }
        mock_verify_signature.return_value = True

        self.client.post(reverse("payments:create-order", args=[self.order.id]), format="json")
        response = self.client.post(
            reverse("payments:verify", args=[self.order.id]),
            {
                "razorpay_order_id": "order_test_123",
                "razorpay_payment_id": "pay_test_123",
                "razorpay_signature": "valid_signature",
            },
            format="json",
        )

        self.order.refresh_from_db()

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(self.order.status, Order.Status.PLACED)
        self.assertEqual(Payment.objects.count(), 1)
        self.assertEqual(Payment.objects.first().status, Payment.Status.SUCCEEDED)
        self.assertEqual(Payment.objects.first().provider_payment_id, "pay_test_123")

    @patch("apps.payments.views.create_razorpay_order")
    def test_paid_order_cannot_create_payment_twice(self, mock_create_razorpay_order):
        mock_create_razorpay_order.return_value = {
            "id": "order_test_123",
            "amount": 54900,
            "currency": "INR",
        }
        self.client.post(reverse("payments:create-order", args=[self.order.id]), format="json")

        self.order.status = Order.Status.PLACED
        self.order.save(update_fields=["status", "updated_at"])

        response = self.client.post(reverse("payments:create-order", args=[self.order.id]), format="json")

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    @patch("apps.payments.views.create_razorpay_order")
    @patch("apps.payments.views.verify_razorpay_signature")
    def test_invalid_signature_fails_payment_verification(self, mock_verify_signature, mock_create_razorpay_order):
        mock_create_razorpay_order.return_value = {
            "id": "order_test_123",
            "amount": 54900,
            "currency": "INR",
        }
        mock_verify_signature.return_value = False
        Payment.objects.create(
            order=self.order,
            amount=self.order.total,
            provider=Payment.Provider.RAZORPAY,
            status=Payment.Status.PENDING,
            transaction_reference="order-1",
            provider_order_id="order_test_123",
        )

        response = self.client.post(
            reverse("payments:verify", args=[self.order.id]),
            {
                "razorpay_order_id": "order_test_123",
                "razorpay_payment_id": "pay_test_123",
                "razorpay_signature": "bad_signature",
            },
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("error", response.data)
        self.assertIn("request_id", response.data["error"])

    @override_settings(RAZORPAY_WEBHOOK_SECRET="webhook_secret")
    def test_razorpay_payment_webhook_marks_order_paid(self):
        payment = Payment.objects.create(
            order=self.order,
            amount=self.order.total,
            provider=Payment.Provider.RAZORPAY,
            status=Payment.Status.PENDING,
            transaction_reference=f"order-{self.order.id}",
            provider_order_id="order_test_123",
        )
        payload = {
            "event": "payment.captured",
            "payload": {
                "payment": {
                    "entity": {
                        "id": "pay_test_123",
                        "order_id": payment.provider_order_id,
                    }
                }
            },
        }
        raw_body = json.dumps(payload).encode("utf-8")
        signature = hmac.new(b"webhook_secret", raw_body, sha256).hexdigest()

        response = self.client.post(
            reverse("payments:razorpay-webhook"),
            data=raw_body,
            content_type="application/json",
            HTTP_X_RAZORPAY_SIGNATURE=signature,
        )

        self.order.refresh_from_db()
        payment.refresh_from_db()

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["status"], "ok")
        self.assertEqual(self.order.status, Order.Status.PLACED)
        self.assertEqual(payment.status, Payment.Status.SUCCEEDED)
        self.assertEqual(payment.provider_payment_id, "pay_test_123")

    @override_settings(RAZORPAY_WEBHOOK_SECRET="webhook_secret")
    def test_razorpay_refund_webhook_updates_refund_status(self):
        self.order.status = Order.Status.CANCELLED
        self.order.save(update_fields=["status", "updated_at"])
        payment = Payment.objects.create(
            order=self.order,
            amount=self.order.total,
            provider=Payment.Provider.RAZORPAY,
            status=Payment.Status.REFUND_PENDING,
            transaction_reference="pay_test_123",
            provider_order_id="order_test_123",
            provider_payment_id="pay_test_123",
        )
        refund = Refund.objects.create(
            payment=payment,
            amount=self.order.total,
            status=Refund.Status.PENDING,
            reason="customer_cancelled",
            provider_refund_id="rfnd_test_123",
            provider_status="pending",
        )
        payload = {
            "event": "refund.processed",
            "payload": {
                "refund": {
                    "entity": {
                        "id": refund.provider_refund_id,
                        "payment_id": payment.provider_payment_id,
                        "amount": 54900,
                        "status": "processed",
                        "notes": {"reason": "customer_cancelled"},
                    }
                }
            },
        }
        raw_body = json.dumps(payload).encode("utf-8")
        signature = hmac.new(b"webhook_secret", raw_body, sha256).hexdigest()

        response = self.client.post(
            reverse("payments:razorpay-webhook"),
            data=raw_body,
            content_type="application/json",
            HTTP_X_RAZORPAY_SIGNATURE=signature,
        )

        payment.refresh_from_db()
        refund.refresh_from_db()

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(refund.status, Refund.Status.PROCESSED)
        self.assertEqual(payment.status, Payment.Status.REFUNDED)

    @patch("apps.payments.services.get_razorpay_client")
    def test_cancelled_order_can_request_refund(self, mock_get_client):
        self.order.status = Order.Status.CANCELLED
        self.order.save(update_fields=["status", "updated_at"])
        Payment.objects.create(
            order=self.order,
            amount=self.order.total,
            provider=Payment.Provider.RAZORPAY,
            status=Payment.Status.SUCCEEDED,
            transaction_reference="pay_test_123",
            provider_order_id="order_test_123",
            provider_payment_id="pay_test_123",
        )
        mock_get_client.return_value.payment.refund.return_value = {
            "id": "rfnd_test_123",
            "status": "pending",
            "notes": {"reason": "support_refund"},
        }

        response = self.client.post(
            reverse("payments:refund", args=[self.order.id]),
            {"reason": "support_refund"},
            format="json",
        )

        payment = Payment.objects.get(order=self.order)
        refund = payment.refunds.get()

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(refund.provider_refund_id, "rfnd_test_123")
        self.assertEqual(refund.status, Refund.Status.PENDING)
        self.assertEqual(payment.status, Payment.Status.REFUND_PENDING)

    @patch("apps.payments.services.get_razorpay_client")
    def test_customer_cancellation_auto_initiates_refund_for_paid_order(self, mock_get_client):
        self.order.status = Order.Status.PLACED
        self.order.save(update_fields=["status", "updated_at"])
        Payment.objects.create(
            order=self.order,
            amount=self.order.total,
            provider=Payment.Provider.RAZORPAY,
            status=Payment.Status.SUCCEEDED,
            transaction_reference="pay_test_123",
            provider_order_id="order_test_123",
            provider_payment_id="pay_test_123",
        )
        mock_get_client.return_value.payment.refund.return_value = {
            "id": "rfnd_test_456",
            "status": "processed",
            "notes": {"reason": "customer_cancelled"},
        }

        response = self.client.post(reverse("orders:cancel", args=[self.order.id]), format="json")

        self.order.refresh_from_db()
        payment = Payment.objects.get(order=self.order)
        refund = payment.refunds.get()

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(self.order.status, Order.Status.CANCELLED)
        self.assertEqual(payment.status, Payment.Status.REFUNDED)
        self.assertEqual(refund.status, Refund.Status.PROCESSED)

    @override_settings(RAZORPAY_WEBHOOK_SECRET="webhook_secret")
    def test_duplicate_webhook_is_ignored_after_first_processing(self):
        Payment.objects.create(
            order=self.order,
            amount=self.order.total,
            provider=Payment.Provider.RAZORPAY,
            status=Payment.Status.PENDING,
            transaction_reference=f"order-{self.order.id}",
            provider_order_id="order_test_123",
        )
        payload = {
            "event": "payment.captured",
            "payload": {
                "payment": {
                    "entity": {
                        "id": "pay_dup_123",
                        "order_id": "order_test_123",
                    }
                }
            },
        }
        raw_body = json.dumps(payload).encode("utf-8")
        signature = hmac.new(b"webhook_secret", raw_body, sha256).hexdigest()

        first_response = self.client.post(
            reverse("payments:razorpay-webhook"),
            data=raw_body,
            content_type="application/json",
            HTTP_X_RAZORPAY_SIGNATURE=signature,
        )
        second_response = self.client.post(
            reverse("payments:razorpay-webhook"),
            data=raw_body,
            content_type="application/json",
            HTTP_X_RAZORPAY_SIGNATURE=signature,
        )

        self.assertEqual(first_response.status_code, status.HTTP_200_OK)
        self.assertEqual(second_response.status_code, status.HTTP_200_OK)
        self.assertEqual(second_response.data["status"], "duplicate")
        self.assertEqual(PaymentWebhookEvent.objects.count(), 1)
        self.assertEqual(PaymentWebhookEvent.objects.first().attempts, 2)
        self.assertEqual(Notification.objects.filter(title="Payment successful").count(), 1)

    @patch("apps.payments.services.get_razorpay_client")
    def test_failed_refund_can_be_retried(self, mock_get_client):
        self.order.status = Order.Status.CANCELLED
        self.order.save(update_fields=["status", "updated_at"])
        payment = Payment.objects.create(
            order=self.order,
            amount=self.order.total,
            provider=Payment.Provider.RAZORPAY,
            status=Payment.Status.SUCCEEDED,
            transaction_reference="pay_test_123",
            provider_order_id="order_test_123",
            provider_payment_id="pay_test_123",
        )
        refund = Refund.objects.create(
            payment=payment,
            amount=self.order.total,
            status=Refund.Status.FAILED,
            reason="customer_cancelled",
            provider_status="failed",
            last_error="Initial failure",
        )
        mock_get_client.return_value.payment.refund.return_value = {
            "id": "rfnd_retry_123",
            "status": "pending",
            "notes": {"reason": "customer_cancelled", "retry_of": str(refund.id)},
        }

        self.client.force_authenticate(user=self.admin)
        response = self.client.post(reverse("payments:refund-retry", args=[refund.id]), format="json")

        refund.refresh_from_db()
        new_refund = Refund.objects.exclude(id=refund.id).get()
        payment.refresh_from_db()

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(refund.retry_count, 1)
        self.assertEqual(new_refund.status, Refund.Status.PENDING)
        self.assertEqual(payment.status, Payment.Status.REFUND_PENDING)

    @patch("apps.payments.services.get_razorpay_client")
    def test_admin_can_sync_settlements_and_reconciliation(self, mock_get_client):
        payment = Payment.objects.create(
            order=self.order,
            amount=self.order.total,
            provider=Payment.Provider.RAZORPAY,
            status=Payment.Status.SUCCEEDED,
            transaction_reference="pay_test_123",
            provider_order_id="order_test_123",
            provider_payment_id="pay_test_123",
        )
        client = mock_get_client.return_value
        client.settlement.all.return_value = {
            "items": [
                {
                    "id": "setl_test_123",
                    "amount": 54900,
                    "status": "processed",
                    "fees": 1200,
                    "tax": 216,
                    "utr": "UTR123",
                    "created_at": 1713411000,
                }
            ]
        }
        client.settlement.report.return_value = {
            "items": [
                {
                    "entity_id": "pay_test_123",
                    "type": "payment",
                    "debit": 0,
                    "credit": 53700,
                    "amount": 54900,
                    "fee": 1200,
                    "tax": 216,
                    "settlement_id": "setl_test_123",
                    "payment_id": "pay_test_123",
                    "order_id": str(self.order.id),
                    "notes": "Captured payment",
                }
            ]
        }

        self.client.force_authenticate(user=self.admin)
        response = self.client.post(
            reverse("payments:settlement-sync"),
            {"count": 10, "year": 2026, "month": 4, "day": 18},
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["settlements_synced"], 1)
        self.assertEqual(response.data["reconciliation_entries_synced"], 1)
        settlement = Settlement.objects.get(provider_settlement_id="setl_test_123")
        recon_entry = SettlementReconEntry.objects.get(settlement=settlement, entity_id="pay_test_123")
        self.assertEqual(settlement.utr, "UTR123")
        self.assertEqual(recon_entry.payment, payment)
