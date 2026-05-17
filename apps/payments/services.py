from datetime import datetime, timezone as dt_timezone
import hmac
import json
from decimal import Decimal
from hashlib import sha256

import razorpay
from django.conf import settings
from django.core.exceptions import ImproperlyConfigured
from django.utils import timezone

from .models import Payment, PaymentWebhookEvent, Refund, Settlement, SettlementReconEntry


def get_razorpay_client():
    return razorpay.Client(auth=(settings.RAZORPAY_KEY_ID, settings.RAZORPAY_KEY_SECRET))


def amount_to_paise(amount):
    return int((Decimal(amount) * Decimal("100")).quantize(Decimal("1")))


def create_razorpay_order(*, order, payment):
    client = get_razorpay_client()
    payload = {
        "amount": amount_to_paise(payment.amount),
        "currency": settings.RAZORPAY_CURRENCY,
        "receipt": f"order_{order.id}",
        "notes": {
            "order_id": str(order.id),
            "customer_email": order.user.email,
        },
    }
    return client.order.create(data=payload)


def verify_razorpay_signature(*, razorpay_order_id, razorpay_payment_id, razorpay_signature):
    body = f"{razorpay_order_id}|{razorpay_payment_id}".encode("utf-8")
    secret = settings.RAZORPAY_KEY_SECRET.encode("utf-8")
    expected_signature = hmac.new(secret, body, sha256).hexdigest()
    return hmac.compare_digest(expected_signature, razorpay_signature)


def verify_razorpay_webhook_signature(*, raw_body, razorpay_signature):
    secret = settings.RAZORPAY_WEBHOOK_SECRET
    if not secret:
        raise ImproperlyConfigured("RAZORPAY_WEBHOOK_SECRET must be configured for webhook verification.")

    expected_signature = hmac.new(secret.encode("utf-8"), raw_body, sha256).hexdigest()
    return hmac.compare_digest(expected_signature, razorpay_signature)


def parse_webhook_body(raw_body):
    return json.loads(raw_body.decode("utf-8"))


def paise_to_amount(value):
    return (Decimal(str(value or 0)) / Decimal("100")).quantize(Decimal("0.01"))


def parse_provider_timestamp(timestamp_value):
    if not timestamp_value:
        return None
    return datetime.fromtimestamp(timestamp_value, tz=dt_timezone.utc)


def compute_webhook_idempotency_key(*, raw_body):
    return sha256(raw_body).hexdigest()


def log_webhook_event(*, provider, event_type, raw_body, signature, payload):
    event, created = PaymentWebhookEvent.objects.get_or_create(
        idempotency_key=compute_webhook_idempotency_key(raw_body=raw_body),
        defaults={
            "provider": provider,
            "event_type": event_type,
            "signature": signature,
            "payload": payload,
        },
    )
    if not created:
        event.attempts += 1
        event.signature = signature
        event.payload = payload
        event.event_type = event_type
        event.save(update_fields=["attempts", "signature", "payload", "event_type", "updated_at"])
    return event, created


def map_refund_status(provider_status):
    normalized = (provider_status or "").lower()
    if normalized == "processed":
        return Refund.Status.PROCESSED
    if normalized == "failed":
        return Refund.Status.FAILED
    return Refund.Status.PENDING


def sync_payment_refund_status(payment):
    active_refunds = payment.refunds.exclude(status=Refund.Status.FAILED)
    refunded_amount = sum(
        (refund.amount for refund in active_refunds.filter(status=Refund.Status.PROCESSED)),
        Decimal("0.00"),
    )
    has_pending_refund = active_refunds.filter(status=Refund.Status.PENDING).exists()

    if refunded_amount >= payment.amount:
        next_status = Payment.Status.REFUNDED
    elif refunded_amount > 0:
        next_status = Payment.Status.PARTIALLY_REFUNDED
    elif has_pending_refund:
        next_status = Payment.Status.REFUND_PENDING
    else:
        next_status = Payment.Status.SUCCEEDED

    if payment.status != next_status:
        payment.status = next_status
        payment.save(update_fields=["status", "updated_at"])

    return payment


def create_refund_record(
    *,
    payment,
    amount,
    reason="",
    provider_refund_id=None,
    provider_status="",
    status=Refund.Status.PENDING,
    notes=None,
):
    defaults = {
        "payment": payment,
        "amount": Decimal(amount),
        "reason": reason,
        "provider_status": provider_status,
        "status": status,
        "notes": notes or {},
    }

    if provider_refund_id:
        refund, _ = Refund.objects.update_or_create(
            provider_refund_id=provider_refund_id,
            defaults=defaults,
        )
    else:
        refund = Refund.objects.create(**defaults)

    sync_payment_refund_status(payment)
    return refund


def refresh_refund_from_payload(refund, payload):
    updated_refund = create_refund_record(
        payment=refund.payment,
        amount=paise_to_amount(payload.get("amount")) if payload.get("amount") is not None else refund.amount,
        reason=(payload.get("notes") or {}).get("reason", refund.reason),
        provider_refund_id=payload.get("id") or refund.provider_refund_id,
        provider_status=payload.get("status", refund.provider_status),
        status=map_refund_status(payload.get("status")),
        notes=payload.get("notes") or refund.notes,
    )
    updated_refund.last_error = ""
    updated_refund.save(update_fields=["last_error", "updated_at"])
    return updated_refund


def refundable_balance(payment):
    already_requested = sum(
        (refund.amount for refund in payment.refunds.exclude(status=Refund.Status.FAILED)),
        Decimal("0.00"),
    )
    remaining = payment.amount - already_requested
    return remaining if remaining > Decimal("0.00") else Decimal("0.00")


def create_razorpay_refund(*, payment, amount=None, reason="", notes=None):
    if payment.provider != Payment.Provider.RAZORPAY:
        raise ValueError("Only Razorpay payments can be refunded through Razorpay.")
    if not payment.provider_payment_id:
        raise ValueError("This payment does not have a captured Razorpay payment ID.")

    remaining_amount = refundable_balance(payment)
    if remaining_amount <= Decimal("0.00"):
        raise ValueError("This payment has already been fully refunded.")

    refund_amount = Decimal(amount) if amount is not None else remaining_amount
    if refund_amount <= Decimal("0.00"):
        raise ValueError("Refund amount must be greater than zero.")
    if refund_amount > remaining_amount:
        raise ValueError("Refund amount exceeds the remaining refundable balance.")

    client = get_razorpay_client()
    payload = {
        "amount": amount_to_paise(refund_amount),
        "speed": "normal",
        "notes": {
            "order_id": str(payment.order_id),
            "reason": reason or "order_cancellation",
            **(notes or {}),
        },
    }
    response = client.payment.refund(payment.provider_payment_id, data=payload)
    provider_status = response.get("status", "")
    return create_refund_record(
        payment=payment,
        amount=refund_amount,
        reason=reason,
        provider_refund_id=response.get("id"),
        provider_status=provider_status,
        status=map_refund_status(provider_status),
        notes=response.get("notes") or payload["notes"],
    )


def sync_razorpay_refund(refund):
    if not refund.provider_refund_id:
        return refund
    payload = get_razorpay_client().refund.fetch(refund.provider_refund_id)
    return refresh_refund_from_payload(refund, payload)


def retry_refund(refund):
    refund.retry_count += 1
    refund.last_retry_at = timezone.now()
    refund.save(update_fields=["retry_count", "last_retry_at", "updated_at"])

    if refund.status == Refund.Status.PROCESSED:
        return refund

    if refund.provider_refund_id:
        latest_refund = sync_razorpay_refund(refund)
        if latest_refund.status != Refund.Status.FAILED:
            return latest_refund

    try:
        new_refund = create_razorpay_refund(
            payment=refund.payment,
            amount=refund.amount,
            reason=refund.reason or "retry_refund",
            notes={"retry_of": str(refund.id)},
        )
        refund.last_error = ""
        refund.save(update_fields=["last_error", "updated_at"])
        return new_refund
    except Exception as exc:  # noqa: BLE001
        refund.last_error = str(exc)
        refund.save(update_fields=["last_error", "updated_at"])
        raise


def mark_payment_succeeded(*, payment, provider_payment_id=None, signature="", provider_order_id=None):
    changed = payment.status != Payment.Status.SUCCEEDED or payment.provider_payment_id != provider_payment_id
    payment.status = Payment.Status.SUCCEEDED
    if provider_payment_id:
        payment.transaction_reference = provider_payment_id
        payment.provider_payment_id = provider_payment_id
    if provider_order_id:
        payment.provider_order_id = provider_order_id
    if signature:
        payment.signature = signature
    payment.save(
        update_fields=[
            "status",
            "transaction_reference",
            "provider_order_id",
            "provider_payment_id",
            "signature",
            "updated_at",
        ]
    )

    order = payment.order
    if order.status == order.Status.PENDING_PAYMENT:
        order.status = order.Status.PLACED
        order.save(update_fields=["status", "updated_at"])
        changed = True

    return payment, changed


def mark_payment_failed(*, payment, provider_payment_id=None):
    changed = payment.status != Payment.Status.FAILED
    payment.status = Payment.Status.FAILED
    if provider_payment_id:
        payment.provider_payment_id = provider_payment_id
    payment.save(update_fields=["status", "provider_payment_id", "updated_at"])
    return payment, changed


def create_payment_refund_for_order(*, order, amount=None, reason=""):
    try:
        payment = order.payment
    except Payment.DoesNotExist:
        return None

    if payment.status not in {
        Payment.Status.SUCCEEDED,
        Payment.Status.PARTIALLY_REFUNDED,
        Payment.Status.REFUND_PENDING,
    }:
        return None

    if payment.provider == Payment.Provider.RAZORPAY:
        return create_razorpay_refund(
            payment=payment,
            amount=amount,
            reason=reason or "order_cancelled",
        )

    refund_amount = Decimal(amount) if amount is not None else refundable_balance(payment)
    if refund_amount <= Decimal("0.00"):
        return None

    return create_refund_record(
        payment=payment,
        amount=refund_amount,
        reason=reason,
        status=Refund.Status.PROCESSED,
        provider_status="processed",
        notes={"source": "manual_refund"},
    )


def sync_settlement_from_payload(payload):
    settlement, _ = Settlement.objects.update_or_create(
        provider_settlement_id=payload["id"],
        defaults={
            "status": payload.get("status", ""),
            "amount": paise_to_amount(payload.get("amount")),
            "fees": paise_to_amount(payload.get("fees")),
            "tax": paise_to_amount(payload.get("tax")),
            "utr": payload.get("utr", ""),
            "provider_created_at": parse_provider_timestamp(payload.get("created_at")),
            "settled_at": parse_provider_timestamp(payload.get("processed_at") or payload.get("created_at")),
            "raw_payload": payload,
        },
    )
    return settlement


def sync_razorpay_settlement(settlement_id):
    payload = get_razorpay_client().settlement.fetch(settlement_id)
    return sync_settlement_from_payload(payload)


def sync_recent_razorpay_settlements(*, count=20, skip=0):
    response = get_razorpay_client().settlement.all({"count": count, "skip": skip})
    settlements = []
    for item in response.get("items", []):
        settlements.append(sync_settlement_from_payload(item))
    return settlements


def sync_settlement_reconciliation(*, year, month, day=None, count=100, skip=0):
    payload = {"year": year, "month": month, "count": count, "skip": skip}
    if day is not None:
        payload["day"] = day
    response = get_razorpay_client().settlement.report(payload)
    entries = []
    for item in response.get("items", []):
        settlement = Settlement.objects.filter(provider_settlement_id=item.get("settlement_id")).first()
        if settlement is None and item.get("settlement_id"):
            settlement = sync_razorpay_settlement(item["settlement_id"])
        payment = Payment.objects.filter(provider_payment_id=item.get("payment_id")).first()
        refund = Refund.objects.filter(provider_refund_id=item.get("entity_id")).first() if item.get("type") == "refund" else None
        order = None
        if payment is not None:
            order = payment.order
        elif refund is not None:
            order = refund.payment.order

        if settlement is None:
            continue

        entry, _ = SettlementReconEntry.objects.update_or_create(
            settlement=settlement,
            entity_type=item.get("type", ""),
            entity_id=item.get("entity_id", ""),
            defaults={
                "amount": paise_to_amount(item.get("amount")),
                "credit": paise_to_amount(item.get("credit")),
                "debit": paise_to_amount(item.get("debit")),
                "fee": paise_to_amount(item.get("fee")),
                "tax": paise_to_amount(item.get("tax")),
                "payment": payment,
                "refund": refund,
                "order": order,
                "notes": item.get("notes") or "",
                "raw_payload": item,
            },
        )
        entries.append(entry)
    return entries
