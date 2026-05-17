from django.urls import path

from .views import CartDetailView, CartItemCreateView, CartItemDeleteView, CartItemUpdateView, CheckoutView

app_name = "cart"

urlpatterns = [
    path("", CartDetailView.as_view(), name="detail"),
    path("items/", CartItemCreateView.as_view(), name="add-item"),
    path("items/<int:pk>/", CartItemUpdateView.as_view(), name="update-item"),
    path("items/<int:pk>/delete/", CartItemDeleteView.as_view(), name="delete-item"),
    path("checkout/", CheckoutView.as_view(), name="checkout"),
]
