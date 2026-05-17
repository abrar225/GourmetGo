from django.contrib import admin

from .models import Payment, PaymentWebhookEvent, Refund, Settlement, SettlementReconEntry


@admin.register(Payment)
class PaymentAdmin(admin.ModelAdmin):
    list_display = ("order", "provider", "status", "amount", "transaction_reference", "provider_order_id", "created_at")
    list_filter = ("provider", "status")
    search_fields = ("transaction_reference", "order__user__email", "order__restaurant__name")


@admin.register(Refund)
class RefundAdmin(admin.ModelAdmin):
    list_display = ("payment", "amount", "status", "provider_refund_id", "retry_count", "created_at")
    list_filter = ("status",)
    search_fields = ("payment__order__user__email", "provider_refund_id", "reason")


@admin.register(PaymentWebhookEvent)
class PaymentWebhookEventAdmin(admin.ModelAdmin):
    list_display = ("provider", "event_type", "status", "attempts", "processed_at", "created_at")
    list_filter = ("provider", "event_type", "status")
    search_fields = ("event_type", "idempotency_key", "signature")
    readonly_fields = ("payload",)


@admin.register(Settlement)
class SettlementAdmin(admin.ModelAdmin):
    list_display = ("provider_settlement_id", "status", "amount", "fees", "tax", "utr", "settled_at")
    list_filter = ("status",)
    search_fields = ("provider_settlement_id", "utr")
    readonly_fields = ("raw_payload",)


@admin.register(SettlementReconEntry)
class SettlementReconEntryAdmin(admin.ModelAdmin):
    list_display = ("settlement", "entity_type", "entity_id", "amount", "order", "created_at")
    list_filter = ("entity_type",)
    search_fields = ("entity_id", "payment__provider_payment_id", "refund__provider_refund_id")
    readonly_fields = ("raw_payload",)
