from rest_framework import serializers

from .models import Notification, NotificationDelivery


class NotificationDeliverySerializer(serializers.ModelSerializer):
    class Meta:
        model = NotificationDelivery
        fields = (
            "channel",
            "status",
            "destination",
            "provider",
            "provider_message_id",
            "error_message",
            "attempts",
            "sent_at",
        )


class NotificationSerializer(serializers.ModelSerializer):
    deliveries = NotificationDeliverySerializer(many=True, read_only=True)

    class Meta:
        model = Notification
        fields = ("id", "order", "kind", "title", "message", "is_read", "created_at", "read_at", "deliveries")
