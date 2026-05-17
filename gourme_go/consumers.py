import time
from urllib.parse import parse_qs

from channels.db import database_sync_to_async
from channels.generic.websocket import AsyncJsonWebsocketConsumer
from django.contrib.auth import get_user_model
from rest_framework_simplejwt.tokens import AccessToken, TokenError

from apps.orders.models import Order

from .realtime import order_group_name, user_group_name

User = get_user_model()

# ✅ PHASE 3: Per-user send-rate throttle.
# Module-level dict keyed by user_id → last send timestamp.
# This prevents a single backend event (e.g. rider ping) from flooding
# every connected client with rapid push_event calls.
# The 2-second window means at most 30 pushes/minute per user regardless
# of how many Celery tasks or signals fire.
_last_sent: dict[int, float] = {}
_THROTTLE_SECONDS = 2.0


@database_sync_to_async
def _authenticate_user_from_token(raw_token):
    if not raw_token:
        return None
    try:
        access = AccessToken(raw_token)
    except TokenError:
        return None

    user_id = access.get("user_id")
    if not user_id:
        return None
    return User.objects.filter(pk=user_id, is_active=True).first()


@database_sync_to_async
def _has_order_access(user, order_id):
    order = (
        Order.objects.select_related(
            "user",
            "restaurant__owner",
            "delivery_assignment",
        )
        .filter(pk=order_id)
        .first()
    )
    if order is None:
        return False
    if user.role == user.Role.ADMIN:
        return True
    if order.user_id == user.id:
        return True
    if order.restaurant.owner_id == user.id:
        return True
    assignment = getattr(order, "delivery_assignment", None)
    return assignment is not None and assignment.partner_id == user.id


class BaseAuthenticatedRealtimeConsumer(AsyncJsonWebsocketConsumer):
    user = None

    async def _resolve_token(self):
        query_string = self.scope.get("query_string", b"").decode()
        params = parse_qs(query_string)
        token = params.get("token", [""])[0].strip()
        if token:
            return token

        headers = {key.decode().lower(): value.decode() for key, value in self.scope.get("headers", [])}
        auth_header = headers.get("authorization", "")
        if auth_header.lower().startswith("bearer "):
            return auth_header.split(" ", 1)[1].strip()

        return ""

    async def connect(self):
        token = await self._resolve_token()
        self.user = await _authenticate_user_from_token(token)
        if self.user is None:
            await self.close(code=4401)
            return
        await self.accept()

    async def push_event(self, event):
        """
        ✅ PHASE 3 THROTTLE: Only push to this user's socket at most once
        every _THROTTLE_SECONDS. This prevents a rapid stream of backend
        signals (e.g. delivery location pings) from triggering a full
        HTTP refetch on the frontend for every single event.

        The frontend debounce (1.5s) and this server-side throttle (2s)
        work in tandem as two layers of protection.
        """
        uid = self.user.id
        now = time.monotonic()
        if now - _last_sent.get(uid, 0.0) < _THROTTLE_SECONDS:
            return  # drop — client will get the next event within 2 seconds
        _last_sent[uid] = now
        await self.send_json(event["event"])


class UserRealtimeConsumer(BaseAuthenticatedRealtimeConsumer):
    group_name = ""

    async def connect(self):
        await super().connect()
        if self.user is None:
            return
        self.group_name = user_group_name(self.user.id)
        await self.channel_layer.group_add(self.group_name, self.channel_name)
        await self.send_json({"scope": "system", "event_type": "connected"})

    async def disconnect(self, close_code):
        if self.group_name:
            await self.channel_layer.group_discard(self.group_name, self.channel_name)
        # ✅ Clean up throttle state for this user on disconnect
        if self.user:
            _last_sent.pop(self.user.id, None)


class OrderRealtimeConsumer(BaseAuthenticatedRealtimeConsumer):
    group_name = ""

    async def connect(self):
        await super().connect()
        if self.user is None:
            return
        order_id = int(self.scope["url_route"]["kwargs"]["order_id"])
        allowed = await _has_order_access(self.user, order_id)
        if not allowed:
            await self.close(code=4403)
            return

        self.group_name = order_group_name(order_id)
        await self.channel_layer.group_add(self.group_name, self.channel_name)
        await self.send_json({"scope": "system", "event_type": "connected", "order_id": order_id})

    async def disconnect(self, close_code):
        if self.group_name:
            await self.channel_layer.group_discard(self.group_name, self.channel_name)
        # ✅ Clean up throttle state for this user on disconnect
        if self.user:
            _last_sent.pop(self.user.id, None)
