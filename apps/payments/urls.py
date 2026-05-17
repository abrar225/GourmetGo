from django.urls import path

from .views import (
    PaymentCreateOrderView,
    PaymentRefundCreateView,
    PaymentRefundRetryView,
    PaymentVerifyView,
    PaymentWebhookEventListView,
    RazorpayWebhookView,
    SettlementListView,
    SettlementSyncView,
)

app_name = "payments"

urlpatterns = [
    path("orders/<int:order_id>/create/", PaymentCreateOrderView.as_view(), name="create-order"),
    path("orders/<int:order_id>/verify/", PaymentVerifyView.as_view(), name="verify"),
    path("orders/<int:order_id>/refunds/", PaymentRefundCreateView.as_view(), name="refund"),
    path("refunds/<int:refund_id>/retry/", PaymentRefundRetryView.as_view(), name="refund-retry"),
    path("webhooks/events/", PaymentWebhookEventListView.as_view(), name="webhook-events"),
    path("webhooks/razorpay/", RazorpayWebhookView.as_view(), name="razorpay-webhook"),
    path("settlements/", SettlementListView.as_view(), name="settlement-list"),
    path("settlements/sync/", SettlementSyncView.as_view(), name="settlement-sync"),
]
