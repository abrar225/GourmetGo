from decimal import Decimal
from unittest.mock import Mock, patch

from django.urls import reverse
from django.test import override_settings
from rest_framework import status
from rest_framework.test import APITestCase

from apps.accounts.models import User
from apps.notifications.models import Notification, NotificationDelivery
from apps.notifications.tasks import retry_failed_notification_deliveries_task
from apps.notifications.utils import create_notification
from apps.orders.models import Order
from apps.restaurants.models import Restaurant


class NotificationAPITests(APITestCase):
    def setUp(self):
        self.user = User.objects.create_user(email="notify@example.com", password="StrongPassword123!")
        self.owner = User.objects.create_user(
            email="notify-owner@example.com",
            password="StrongPassword123!",
            role=User.Role.RESTAURANT_OWNER,
        )
        self.restaurant = Restaurant.objects.create(
            owner=self.owner,
            name="Notify Diner",
            description="Notification test",
            address="44 Alert Street",
        )
        self.address = self.user.addresses.create(
            label="Home",
            recipient_name="Notify User",
            phone_number="+910000000000",
            line_1="44 Alert Street",
            city="Mumbai",
            state="MH",
            postal_code="400001",
            is_default=True,
        )
        self.order = Order.objects.create(
            user=self.user,
            restaurant=self.restaurant,
            delivery_address=self.address,
            delivery_address_text="Notify User, +910000000000, 44 Alert Street, Mumbai, MH, 400001",
            status=Order.Status.PLACED,
            subtotal=Decimal("199.00"),
            total=Decimal("199.00"),
        )
        self.notification = Notification.objects.create(
            recipient=self.user,
            order=self.order,
            kind="order_update",
            title="Order placed",
            message="Your order has been placed.",
        )

    def test_user_can_list_notifications(self):
        self.client.force_authenticate(user=self.user)

        response = self.client.get(reverse("notifications:list"))

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["count"], 1)
        self.assertEqual(response.data["results"][0]["title"], "Order placed")

    def test_user_can_mark_notification_as_read(self):
        self.client.force_authenticate(user=self.user)

        response = self.client.post(reverse("notifications:mark-read", args=[self.notification.id]), format="json")
        self.notification.refresh_from_db()

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertTrue(self.notification.is_read)

    @override_settings(
        NOTIFICATION_EMAIL_ENABLED=True,
        RESEND_API_KEY="re_test_key",
        DEFAULT_FROM_EMAIL="noreply@gourmego.com",
    )
    @patch("apps.notifications.services.resend.Emails.send")
    def test_notification_email_delivery_is_tracked(self, mock_resend_send):
        mock_resend_send.return_value = Mock(id="re_test_123")

        notification = create_notification(
            recipient=self.user,
            order=self.order,
            kind="payment_update",
            title="Payment received",
            message="Your payment has been received.",
        )

        delivery = notification.deliveries.get(channel=NotificationDelivery.Channel.EMAIL)

        self.assertEqual(notification.deliveries.count(), 1)
        self.assertEqual(delivery.status, NotificationDelivery.Status.SENT)
        self.assertEqual(delivery.provider_message_id, "re_test_123")

    @override_settings(
        BACKGROUND_JOBS_ENABLED=False,
        NOTIFICATION_EMAIL_ENABLED=True,
        RESEND_API_KEY="re_test_key",
        DEFAULT_FROM_EMAIL="noreply@gourmego.com",
    )
    @patch("apps.notifications.services.resend.Emails.send")
    def test_failed_notification_delivery_can_be_retried_by_task(self, mock_resend_send):
        mock_resend_send.side_effect = [Exception("API error"), Mock(id="re_retry_123")]

        notification = create_notification(
            recipient=self.user,
            order=self.order,
            kind="payment_update",
            title="Retry payment update",
            message="Your payment update is being retried.",
        )

        delivery = notification.deliveries.get(channel=NotificationDelivery.Channel.EMAIL)
        self.assertEqual(delivery.status, NotificationDelivery.Status.FAILED)

        result = retry_failed_notification_deliveries_task()
        delivery.refresh_from_db()

        self.assertEqual(result["retried"], 1)
        self.assertEqual(delivery.status, NotificationDelivery.Status.SENT)
        self.assertEqual(delivery.provider_message_id, "re_retry_123")

    @override_settings(
        BACKGROUND_JOBS_ENABLED=False,
        NOTIFICATION_SMS_ENABLED=True,
        SMS_WEBHOOK_URL="https://sms.example.test/send",
        SMS_WEBHOOK_TOKEN="sms-token",
    )
    @patch("apps.notifications.services.requests.post")
    def test_notification_sms_delivery_is_tracked(self, mock_post):
        response = Mock()
        response.status_code = 200
        response.json.return_value = {"id": "sms_123"}
        mock_post.return_value = response

        notification = create_notification(
            recipient=self.user,
            order=self.order,
            kind="delivery_update",
            title="SMS update",
            message="Your rider is nearby.",
            channels=[NotificationDelivery.Channel.SMS],
        )

        delivery = notification.deliveries.get(channel=NotificationDelivery.Channel.SMS)

        self.assertEqual(delivery.status, NotificationDelivery.Status.SENT)
        self.assertEqual(delivery.provider_message_id, "sms_123")

    @override_settings(
        BACKGROUND_JOBS_ENABLED=False,
        NOTIFICATION_WHATSAPP_ENABLED=True,
        WHATSAPP_WEBHOOK_URL="https://whatsapp.example.test/send",
        WHATSAPP_WEBHOOK_TOKEN="wa-token",
    )
    @patch("apps.notifications.services.requests.post")
    def test_notification_whatsapp_delivery_is_tracked(self, mock_post):
        response = Mock()
        response.status_code = 200
        response.json.return_value = {"id": "wa_123"}
        mock_post.return_value = response

        notification = create_notification(
            recipient=self.user,
            order=self.order,
            kind="delivery_update",
            title="WhatsApp update",
            message="Your order has been picked up.",
            channels=[NotificationDelivery.Channel.WHATSAPP],
        )

        delivery = notification.deliveries.get(channel=NotificationDelivery.Channel.WHATSAPP)

        self.assertEqual(delivery.status, NotificationDelivery.Status.SENT)
        self.assertEqual(delivery.provider_message_id, "wa_123")
