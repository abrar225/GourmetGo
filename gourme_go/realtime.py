import logging
from typing import Any

from asgiref.sync import async_to_sync
from channels.layers import get_channel_layer
from django.utils import timezone

logger = logging.getLogger(__name__)


def user_group_name(user_id: int) -> str:
    return f"user_{user_id}"


def order_group_name(order_id: int) -> str:
    return f"order_{order_id}"


def _push_to_group(group: str, event: dict[str, Any]) -> None:
    channel_layer = get_channel_layer()
    if channel_layer is None:
        return
    try:
        async_to_sync(channel_layer.group_send)(
            group,
            {
                "type": "push_event",
                "event": event,
            },
        )
    except Exception as exc:  # noqa: BLE001
        logger.warning("Realtime push skipped for group %s: %s", group, exc)


def publish_order_event(*, order, event_type: str, payload: dict[str, Any] | None = None) -> None:
    """Broadcast an order-scoped realtime event to all relevant participants."""
    event = {
        "scope": "order",
        "event_type": event_type,
        "order_id": order.id,
        "timestamp": timezone.now().isoformat(),
        "payload": payload or {},
    }

    groups = {
        order_group_name(order.id),
        user_group_name(order.user_id),
        user_group_name(order.restaurant.owner_id),
    }
    assignment = getattr(order, "delivery_assignment", None)
    if assignment is not None:
        groups.add(user_group_name(assignment.partner_id))

    for group in groups:
        _push_to_group(group, event)
