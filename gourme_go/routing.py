from django.urls import re_path

from .consumers import OrderRealtimeConsumer, UserRealtimeConsumer

websocket_urlpatterns = [
    re_path(r"^ws/realtime/me/$", UserRealtimeConsumer.as_asgi()),
    re_path(r"^ws/realtime/orders/(?P<order_id>\d+)/$", OrderRealtimeConsumer.as_asgi()),
]
