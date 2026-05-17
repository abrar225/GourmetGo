from decimal import Decimal

from django.db import models
from rest_framework import serializers

from apps.accounts.models import Address
from apps.restaurants.models import MenuItem

from .models import Cart, CartItem


class CartItemSerializer(serializers.ModelSerializer):
    menu_item_id = serializers.IntegerField(source="menu_item.id", read_only=True)
    menu_item_name = serializers.CharField(source="menu_item.name", read_only=True)
    restaurant_name = serializers.CharField(source="menu_item.restaurant.name", read_only=True)
    category = serializers.CharField(source="menu_item.category.name", read_only=True)
    unit_price = serializers.DecimalField(source="menu_item.price", max_digits=8, decimal_places=2, read_only=True)
    subtotal = serializers.SerializerMethodField()

    class Meta:
        model = CartItem
        fields = (
            "id",
            "menu_item_id",
            "menu_item_name",
            "restaurant_name",
            "category",
            "quantity",
            "unit_price",
            "subtotal",
        )

    def get_subtotal(self, obj):
        return f"{obj.menu_item.price * obj.quantity:.2f}"


class CartSerializer(serializers.ModelSerializer):
    items = CartItemSerializer(many=True, read_only=True)
    total_items = serializers.SerializerMethodField()
    total_amount = serializers.SerializerMethodField()
    restaurant = serializers.SerializerMethodField()

    class Meta:
        model = Cart
        fields = ("id", "restaurant", "items", "total_items", "total_amount", "updated_at")

    def get_total_items(self, obj):
        return sum(item.quantity for item in obj.items.all())

    def get_total_amount(self, obj):
        total = sum((item.menu_item.price * item.quantity for item in obj.items.all()), Decimal("0.00"))
        return f"{total:.2f}"

    def get_restaurant(self, obj):
        first_item = next(iter(obj.items.all()), None)
        return first_item.menu_item.restaurant.name if first_item else None


class CartAddItemSerializer(serializers.Serializer):
    menu_item_id = serializers.PrimaryKeyRelatedField(
        source="menu_item",
        queryset=MenuItem.objects.filter(is_available=True, restaurant__is_active=True),
    )
    quantity = serializers.IntegerField(min_value=1, default=1)


class CheckoutSerializer(serializers.Serializer):
    class PaymentMethod(models.TextChoices):
        COD = "cod", "Cash on Delivery"
        UPI = "upi", "UPI (Razorpay)"

    address_id = serializers.PrimaryKeyRelatedField(source="address", queryset=Address.objects.all())
    coupon_code = serializers.CharField(required=False, allow_blank=True, max_length=32)
    payment_method = serializers.ChoiceField(
        choices=PaymentMethod.choices,
        required=False,
        default=PaymentMethod.COD,
    )

    def validate_address(self, value):
        request = self.context["request"]
        if value.user_id != request.user.id:
            raise serializers.ValidationError("You can only use your own saved addresses.")
        return value
