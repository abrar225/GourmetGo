from decimal import Decimal

from rest_framework import serializers

from .models import Payment, PaymentWebhookEvent, Refund, Settlement, SettlementReconEntry


class RefundSerializer(serializers.ModelSerializer):
    class Meta:
        model = Refund
        fields = (
            "id",
            "amount",
            "status",
            "reason",
            "provider_refund_id",
            "provider_status",
            "retry_count",
            "last_retry_at",
            "last_error",
            "created_at",
        )


class PaymentWebhookEventSerializer(serializers.ModelSerializer):
    class Meta:
        model = PaymentWebhookEvent
        fields = (
            "id",
            "provider",
            "event_type",
            "status",
            "attempts",
            "last_error",
            "processed_at",
            "created_at",
        )


class SettlementReconEntrySerializer(serializers.ModelSerializer):
    class Meta:
        model = SettlementReconEntry
        fields = (
            "entity_type",
            "entity_id",
            "amount",
            "credit",
            "debit",
            "fee",
            "tax",
            "order",
        )


class SettlementSerializer(serializers.ModelSerializer):
    entries = SettlementReconEntrySerializer(many=True, read_only=True)

    class Meta:
        model = Settlement
        fields = (
            "id",
            "provider_settlement_id",
            "status",
            "amount",
            "fees",
            "tax",
            "utr",
            "provider_created_at",
            "settled_at",
            "entries",
        )


class PaymentSerializer(serializers.ModelSerializer):
    order_id = serializers.IntegerField(source="order.id", read_only=True)
    refunds = RefundSerializer(many=True, read_only=True)

    class Meta:
        model = Payment
        fields = (
            "id",
            "order_id",
            "provider",
            "status",
            "amount",
            "transaction_reference",
            "provider_order_id",
            "provider_payment_id",
            "refunds",
            "created_at",
        )


class RazorpayOrderSerializer(serializers.Serializer):
    razorpay_order_id = serializers.CharField()
    amount = serializers.IntegerField()
    currency = serializers.CharField()
    key_id = serializers.CharField()
    order_id = serializers.IntegerField()


class RazorpayVerifySerializer(serializers.Serializer):
    razorpay_order_id = serializers.CharField()
    razorpay_payment_id = serializers.CharField()
    razorpay_signature = serializers.CharField()


class RefundCreateSerializer(serializers.Serializer):
    amount = serializers.DecimalField(
        max_digits=10,
        decimal_places=2,
        required=False,
        min_value=Decimal("0.01"),
    )
    reason = serializers.CharField(required=False, allow_blank=True, max_length=255)


class SettlementSyncSerializer(serializers.Serializer):
    count = serializers.IntegerField(required=False, min_value=1, max_value=100, default=20)
    skip = serializers.IntegerField(required=False, min_value=0, default=0)
    year = serializers.IntegerField(required=False, min_value=2000, max_value=2100)
    month = serializers.IntegerField(required=False, min_value=1, max_value=12)
    day = serializers.IntegerField(required=False, min_value=1, max_value=31)
