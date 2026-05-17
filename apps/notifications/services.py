import logging

import requests
import resend
from django.conf import settings
from django.utils import timezone

from .models import NotificationDelivery

logger = logging.getLogger(__name__)


def resolve_phone_number(user):
    if getattr(user, "phone_number", ""):
        return user.phone_number

    default_address = user.addresses.filter(is_default=True).first()
    if default_address is not None:
        return default_address.phone_number

    return ""


def get_enabled_channels(user):
    channels = []
    if settings.NOTIFICATION_EMAIL_ENABLED and user.email:
        channels.append(NotificationDelivery.Channel.EMAIL)
    phone_number = resolve_phone_number(user)
    if settings.NOTIFICATION_SMS_ENABLED and phone_number:
        channels.append(NotificationDelivery.Channel.SMS)
    if settings.NOTIFICATION_WHATSAPP_ENABLED and phone_number:
        channels.append(NotificationDelivery.Channel.WHATSAPP)
    return channels


def build_delivery_payload(notification, destination):
    return {
        "notification_id": notification.id,
        "order_id": notification.order_id,
        "title": notification.title,
        "message": notification.message,
        "destination": destination,
    }


def mark_delivery(delivery, *, status_value, error_message="", provider_message_id="", payload=None):
    now = timezone.now()
    delivery.status = status_value
    delivery.error_message = error_message
    delivery.provider_message_id = provider_message_id
    if payload is not None:
        delivery.payload = payload
    if status_value == NotificationDelivery.Status.SENT:
        delivery.sent_at = now
    delivery.save(
        update_fields=[
            "status",
            "error_message",
            "provider_message_id",
            "payload",
            "sent_at",
            "updated_at",
        ]
    )
    return delivery


def deliver_email(notification, delivery):
    if not settings.RESEND_API_KEY:
        return mark_delivery(
            delivery,
            status_value=NotificationDelivery.Status.SKIPPED,
            error_message="Resend is not configured.",
        )

    resend.api_key = settings.RESEND_API_KEY
    response = resend.Emails.send(
        {
            "from": settings.DEFAULT_FROM_EMAIL,
            "to": [delivery.destination],
            "subject": notification.title,
            "text": notification.message,
        }
    )
    provider_message_id = getattr(response, "id", "")
    return mark_delivery(
        delivery,
        status_value=NotificationDelivery.Status.SENT,
        provider_message_id=provider_message_id,
    )


def deliver_http_notification(notification, delivery, *, endpoint, token, provider_name):
    if not endpoint:
        return mark_delivery(
            delivery,
            status_value=NotificationDelivery.Status.SKIPPED,
            error_message=f"{provider_name} endpoint is not configured.",
        )

    payload = build_delivery_payload(notification, delivery.destination)
    headers = {"Content-Type": "application/json"}
    if token:
        headers["Authorization"] = f"Bearer {token}"

    response = requests.post(endpoint, json=payload, headers=headers, timeout=10)
    if response.status_code >= 400:
        return mark_delivery(
            delivery,
            status_value=NotificationDelivery.Status.FAILED,
            error_message=f"{provider_name} provider returned status {response.status_code}.",
            payload=payload,
        )

    provider_message_id = ""
    try:
        provider_message_id = response.json().get("id", "")
    except Exception:  # noqa: BLE001
        provider_message_id = ""

    return mark_delivery(
        delivery,
        status_value=NotificationDelivery.Status.SENT,
        provider_message_id=provider_message_id,
        payload=payload,
    )


def attempt_delivery(notification, channel):
    destination = notification.recipient.email if channel == NotificationDelivery.Channel.EMAIL else resolve_phone_number(
        notification.recipient
    )
    delivery, _ = NotificationDelivery.objects.get_or_create(
        notification=notification,
        channel=channel,
        defaults={
            "destination": destination,
            "provider": "resend" if channel == NotificationDelivery.Channel.EMAIL else "webhook",
        },
    )
    if delivery.status == NotificationDelivery.Status.SENT:
        return delivery

    delivery.destination = destination
    delivery.attempts += 1
    delivery.last_attempt_at = timezone.now()
    delivery.save(update_fields=["destination", "attempts", "last_attempt_at", "updated_at"])

    try:
        if channel == NotificationDelivery.Channel.EMAIL:
            return deliver_email(notification, delivery)
        if channel == NotificationDelivery.Channel.SMS:
            return deliver_http_notification(
                notification,
                delivery,
                endpoint=settings.SMS_WEBHOOK_URL,
                token=settings.SMS_WEBHOOK_TOKEN,
                provider_name="SMS",
            )
        if channel == NotificationDelivery.Channel.WHATSAPP:
            return deliver_http_notification(
                notification,
                delivery,
                endpoint=settings.WHATSAPP_WEBHOOK_URL,
                token=settings.WHATSAPP_WEBHOOK_TOKEN,
                provider_name="WhatsApp",
            )
    except Exception as exc:  # noqa: BLE001
        logger.warning("Notification delivery failed for %s via %s: %s", notification.id, channel, exc)
        return mark_delivery(
            delivery,
            status_value=NotificationDelivery.Status.FAILED,
            error_message=str(exc),
        )

    return mark_delivery(
        delivery,
        status_value=NotificationDelivery.Status.SKIPPED,
        error_message="Unsupported delivery channel.",
    )


def deliver_notification(notification, channels=None):
    active_channels = channels if channels is not None else get_enabled_channels(notification.recipient)
    deliveries = []
    for channel in active_channels:
        deliveries.append(attempt_delivery(notification, channel))
    return deliveries
