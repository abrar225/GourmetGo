from decimal import Decimal

from django.db.models import Prefetch
from django.db import transaction
from django.shortcuts import get_object_or_404
from rest_framework import generics, permissions, status
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.response import Response
from rest_framework.views import APIView
from django.conf import settings

from apps.notifications.utils import create_notification
from apps.orders.models import Order
from gourme_go.realtime import publish_order_event
from gourme_go.throttles import OpsThrottle, PaymentThrottle, RefundThrottle, WebhookThrottle

from .models import Payment, PaymentWebhookEvent, Refund, Settlement
from .serializers import (
    PaymentSerializer,
    PaymentWebhookEventSerializer,
    RazorpayOrderSerializer,
    RazorpayVerifySerializer,
    RefundCreateSerializer,
    RefundSerializer,
    SettlementSerializer,
    SettlementSyncSerializer,
)
from .services import (
    create_payment_refund_for_order,
    create_razorpay_order,
    create_refund_record,
    log_webhook_event,
    map_refund_status,
    mark_payment_failed,
    mark_payment_succeeded,
    parse_webhook_body,
    retry_refund,
    sync_recent_razorpay_settlements,
    sync_settlement_from_payload,
    sync_settlement_reconciliation,
    verify_razorpay_signature,
    verify_razorpay_webhook_signature,
)


def notify_payment_success(order):
    create_notification(
        recipient=order.user,
        title="Payment successful",
        message=f"Payment for order #{order.id} was successful.",
        kind="payment_update",
        order=order,
    )
    create_notification(
        recipient=order.restaurant.owner,
        title="New paid order",
        message=f"Order #{order.id} has been paid and placed.",
        kind="order_update",
        order=order,
    )


def notify_refund_update(order, refund):
    status_label = refund.status.replace("_", " ")
    amount_label = f"Rs. {refund.amount}"
    create_notification(
        recipient=order.user,
        title="Refund update",
        message=f"Refund of {amount_label} for order #{order.id} is {status_label}.",
        kind="payment_update",
        order=order,
    )
    create_notification(
        recipient=order.restaurant.owner,
        title="Refund processed",
        message=f"Refund of {amount_label} for order #{order.id} is {status_label}.",
        kind="payment_update",
        order=order,
    )


def ensure_admin(user):
    if user.role != user.Role.ADMIN:
        raise PermissionDenied("Only admins can access this payment operations endpoint.")


class PaymentCreateOrderView(APIView):
    permission_classes = [permissions.IsAuthenticated]
    throttle_classes = [PaymentThrottle]

    @transaction.atomic
    def post(self, request, order_id):
        order = get_object_or_404(Order, pk=order_id, user=request.user)

        if order.status != Order.Status.PENDING_PAYMENT:
            raise ValidationError({"order": "This order is not awaiting payment."})

        payment, _ = Payment.objects.get_or_create(
            order=order,
            defaults={
                "provider": Payment.Provider.RAZORPAY,
                "amount": order.total,
                "status": Payment.Status.PENDING,
                "transaction_reference": f"order-{order.id}",
            },
        )
        payment.provider = Payment.Provider.RAZORPAY
        payment.amount = order.total
        payment.status = Payment.Status.PENDING
        payment.provider_payment_id = None
        payment.signature = ""
        payload = create_razorpay_order(order=order, payment=payment)
        payment.provider_order_id = payload["id"]
        payment.save(
            update_fields=[
                "provider",
                "amount",
                "status",
                "provider_order_id",
                "provider_payment_id",
                "signature",
                "updated_at",
            ]
        )

        response_payload = {
            "razorpay_order_id": payload["id"],
            "amount": payload["amount"],
            "currency": payload["currency"],
            "key_id": settings.RAZORPAY_KEY_ID,
            "order_id": order.id,
        }
        return Response(RazorpayOrderSerializer(response_payload).data, status=status.HTTP_201_CREATED)


class PaymentVerifyView(APIView):
    permission_classes = [permissions.IsAuthenticated]
    throttle_classes = [PaymentThrottle]

    @transaction.atomic
    def post(self, request, order_id):
        order = get_object_or_404(Order, pk=order_id, user=request.user)

        if order.status != Order.Status.PENDING_PAYMENT:
            raise ValidationError({"order": "This order is not awaiting payment."})

        serializer = RazorpayVerifySerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        payload = serializer.validated_data

        payment = get_object_or_404(Payment, order=order)
        if payment.provider_order_id != payload["razorpay_order_id"]:
            raise ValidationError({"razorpay_order_id": "This Razorpay order does not match the pending payment."})
        if not verify_razorpay_signature(
            razorpay_order_id=payload["razorpay_order_id"],
            razorpay_payment_id=payload["razorpay_payment_id"],
            razorpay_signature=payload["razorpay_signature"],
        ):
            mark_payment_failed(payment=payment, provider_payment_id=payload["razorpay_payment_id"])
            raise ValidationError({"razorpay_signature": "Unable to verify payment signature."})

        payment, changed = mark_payment_succeeded(
            payment=payment,
            provider_payment_id=payload["razorpay_payment_id"],
            signature=payload["razorpay_signature"],
            provider_order_id=payload["razorpay_order_id"],
        )
        if changed:
            notify_payment_success(order)
            publish_order_event(
                order=order,
                event_type="payment_succeeded",
                payload={
                    "payment_status": payment.status,
                    "order_status": order.status,
                },
            )

        return Response(PaymentSerializer(payment).data, status=status.HTTP_201_CREATED)


class PaymentRefundCreateView(APIView):
    permission_classes = [permissions.IsAuthenticated]
    throttle_classes = [RefundThrottle]

    @transaction.atomic
    def post(self, request, order_id):
        order = get_object_or_404(Order.objects.select_related("restaurant__owner", "user"), pk=order_id)
        if request.user != order.user and request.user != order.restaurant.owner and request.user.role != request.user.Role.ADMIN:
            raise PermissionDenied("You do not have permission to refund this order.")
        if order.status != Order.Status.CANCELLED:
            raise ValidationError({"order": "Refunds can only be created after an order is cancelled."})

        serializer = RefundCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        try:
            refund = create_payment_refund_for_order(
                order=order,
                amount=serializer.validated_data.get("amount"),
                reason=serializer.validated_data.get("reason", "manual_refund"),
            )
        except ValueError as exc:
            raise ValidationError({"refund": str(exc)}) from exc

        if refund is None:
            raise ValidationError({"refund": "No refundable payment was found for this order."})

        notify_refund_update(order, refund)
        order.refresh_from_db()
        return Response(PaymentSerializer(order.payment).data, status=status.HTTP_201_CREATED)


class PaymentRefundRetryView(APIView):
    permission_classes = [permissions.IsAuthenticated]
    throttle_classes = [RefundThrottle]

    @transaction.atomic
    def post(self, request, refund_id):
        refund = get_object_or_404(
            Refund.objects.select_related("payment__order__restaurant__owner", "payment__order__user"),
            pk=refund_id,
        )
        order = refund.payment.order
        if request.user not in {order.restaurant.owner, order.user} and request.user.role != request.user.Role.ADMIN:
            raise PermissionDenied("You do not have permission to retry this refund.")

        try:
            retried_refund = retry_refund(refund)
        except ValueError as exc:
            raise ValidationError({"refund": str(exc)}) from exc

        notify_refund_update(order, retried_refund)
        return Response(RefundSerializer(retried_refund).data, status=status.HTTP_200_OK)


class PaymentWebhookEventListView(generics.ListAPIView):
    serializer_class = PaymentWebhookEventSerializer
    permission_classes = [permissions.IsAuthenticated]
    throttle_classes = [OpsThrottle]

    def get_queryset(self):
        ensure_admin(self.request.user)
        return PaymentWebhookEvent.objects.all()


class SettlementListView(generics.ListAPIView):
    serializer_class = SettlementSerializer
    permission_classes = [permissions.IsAuthenticated]
    throttle_classes = [OpsThrottle]

    def get_queryset(self):
        ensure_admin(self.request.user)
        return Settlement.objects.prefetch_related(
            Prefetch("entries"),
        )


class SettlementSyncView(APIView):
    permission_classes = [permissions.IsAuthenticated]
    throttle_classes = [OpsThrottle]

    @transaction.atomic
    def post(self, request):
        ensure_admin(request.user)
        serializer = SettlementSyncSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        settlements = sync_recent_razorpay_settlements(count=data["count"], skip=data["skip"])
        recon_entries = []
        if data.get("year") and data.get("month"):
            recon_entries = sync_settlement_reconciliation(
                year=data["year"],
                month=data["month"],
                day=data.get("day"),
                count=data["count"],
                skip=data["skip"],
            )

        payload = {
            "settlements_synced": len(settlements),
            "reconciliation_entries_synced": len(recon_entries),
        }
        return Response(payload, status=status.HTTP_200_OK)


class RazorpayWebhookView(APIView):
    permission_classes = [permissions.AllowAny]
    authentication_classes = []
    throttle_classes = [WebhookThrottle]

    @transaction.atomic
    def post(self, request):
        signature = request.headers.get("X-Razorpay-Signature", "")
        if not signature:
            raise ValidationError({"signature": "Missing Razorpay webhook signature."})
        if not verify_razorpay_webhook_signature(raw_body=request.body, razorpay_signature=signature):
            raise ValidationError({"signature": "Unable to verify webhook signature."})

        payload = parse_webhook_body(request.body)
        event_name = payload.get("event", "")
        webhook_event, created = log_webhook_event(
            provider=PaymentWebhookEvent.Provider.RAZORPAY,
            event_type=event_name,
            raw_body=request.body,
            signature=signature,
            payload=payload,
        )
        if not created and webhook_event.status in {
            PaymentWebhookEvent.Status.PROCESSED,
            PaymentWebhookEvent.Status.IGNORED,
        }:
            return Response({"status": "duplicate"}, status=status.HTTP_200_OK)

        handled = False

        try:
            if event_name in {"payment.captured", "order.paid"}:
                payment_entity = payload.get("payload", {}).get("payment", {}).get("entity", {})
                provider_payment_id = payment_entity.get("id")
                provider_order_id = payment_entity.get("order_id")
                payment = Payment.objects.filter(provider_order_id=provider_order_id).select_related(
                    "order__restaurant__owner",
                    "order__user",
                ).first()
                if payment:
                    payment, changed = mark_payment_succeeded(
                        payment=payment,
                        provider_payment_id=provider_payment_id,
                        provider_order_id=provider_order_id,
                    )
                    handled = True
                    if changed:
                        notify_payment_success(payment.order)
                        publish_order_event(
                            order=payment.order,
                            event_type="payment_succeeded_webhook",
                            payload={
                                "payment_status": payment.status,
                                "order_status": payment.order.status,
                            },
                        )

            elif event_name == "payment.failed":
                payment_entity = payload.get("payload", {}).get("payment", {}).get("entity", {})
                payment = Payment.objects.filter(provider_order_id=payment_entity.get("order_id")).select_related(
                    "order__restaurant__owner",
                    "order__user",
                ).first()
                if payment:
                    payment, changed = mark_payment_failed(
                        payment=payment,
                        provider_payment_id=payment_entity.get("id"),
                    )
                    handled = True
                    if changed:
                        create_notification(
                            recipient=payment.order.user,
                            title="Payment failed",
                            message=f"Payment for order #{payment.order.id} failed. Please retry.",
                            kind="payment_update",
                            order=payment.order,
                        )
                        publish_order_event(
                            order=payment.order,
                            event_type="payment_failed",
                            payload={
                                "payment_status": payment.status,
                                "order_status": payment.order.status,
                            },
                        )

            elif event_name in {"refund.created", "refund.processed", "refund.failed"}:
                refund_entity = payload.get("payload", {}).get("refund", {}).get("entity", {})
                payment = Payment.objects.filter(provider_payment_id=refund_entity.get("payment_id")).select_related(
                    "order__restaurant__owner",
                    "order__user",
                ).first()
                if payment:
                    refund = create_refund_record(
                        payment=payment,
                        amount=(
                            payment.amount
                            if not refund_entity.get("amount")
                            else Decimal(str(refund_entity["amount"])) / Decimal("100")
                        ),
                        reason=(refund_entity.get("notes") or {}).get("reason", ""),
                        provider_refund_id=refund_entity.get("id"),
                        provider_status=refund_entity.get("status", ""),
                        status=map_refund_status(refund_entity.get("status")),
                        notes=refund_entity.get("notes") or {},
                    )
                    handled = True
                    notify_refund_update(payment.order, refund)
                    publish_order_event(
                        order=payment.order,
                        event_type="refund_status_updated",
                        payload={
                            "refund_id": refund.id,
                            "refund_status": refund.status,
                        },
                    )

            elif event_name == "settlement.processed":
                settlement_entity = payload.get("payload", {}).get("settlement", {}).get("entity", {})
                if settlement_entity.get("id"):
                    sync_settlement_from_payload(settlement_entity)
                    handled = True

            webhook_event.mark_status(
                PaymentWebhookEvent.Status.PROCESSED if handled else PaymentWebhookEvent.Status.IGNORED
            )
        except Exception as exc:  # noqa: BLE001
            webhook_event.mark_status(PaymentWebhookEvent.Status.FAILED, error_message=str(exc))
            raise

        return Response({"status": "ok" if handled else "ignored"}, status=status.HTTP_200_OK)
