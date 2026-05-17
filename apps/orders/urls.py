from django.urls import path

from .views import (
    AdminOrderActionView,
    AdminOrderListView,
    CustomerOrderCancelView,
    CustomerOrderReorderView,
    OrderDetailView,
    OrderChatMessageListCreateView,
    OrderListView,
    RestaurantOrderListView,
    RestaurantOrderStatusUpdateView,
)

app_name = "orders"

urlpatterns = [
    path("", OrderListView.as_view(), name="list"),
    path("all/", AdminOrderListView.as_view(), name="admin-list"),
    path("<int:pk>/admin-action/", AdminOrderActionView.as_view(), name="admin-action"),
    path("<int:pk>/", OrderDetailView.as_view(), name="detail"),
    path("<int:pk>/cancel/", CustomerOrderCancelView.as_view(), name="cancel"),
    path("<int:pk>/chat/", OrderChatMessageListCreateView.as_view(), name="chat"),
    path("<int:pk>/reorder/", CustomerOrderReorderView.as_view(), name="reorder"),
    path("restaurant/<int:restaurant_id>/", RestaurantOrderListView.as_view(), name="restaurant-list"),
    path("<int:pk>/status/", RestaurantOrderStatusUpdateView.as_view(), name="status-update"),
]
