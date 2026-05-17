from django.core.exceptions import ObjectDoesNotExist
from rest_framework import serializers

from apps.delivery.eta import compute_assignment_tracking_metrics

from .models import Order, OrderChatMessage, OrderItem


class OrderItemSerializer(serializers.ModelSerializer):
    class Meta:
        model = OrderItem
        fields = ("id", "menu_item_name", "quantity", "unit_price", "total_price")


class OrderSerializer(serializers.ModelSerializer):
    restaurant = serializers.CharField(source="restaurant.name", read_only=True)
    restaurant_name = serializers.CharField(source="restaurant.name", read_only=True)
    restaurant_id = serializers.IntegerField(source="restaurant.id", read_only=True)
    customer_name = serializers.SerializerMethodField()
    coupon_code = serializers.CharField(source="coupon.code", read_only=True)
    items = OrderItemSerializer(many=True, read_only=True)
    delivery_assignment_id = serializers.SerializerMethodField()
    delivery_partner = serializers.SerializerMethodField()
    delivery_status = serializers.SerializerMethodField()
    eta_minutes = serializers.SerializerMethodField()
    rider_latitude = serializers.SerializerMethodField()
    rider_longitude = serializers.SerializerMethodField()
    rider_current_location = serializers.SerializerMethodField()
    payment_status = serializers.SerializerMethodField()
    refunded_amount = serializers.SerializerMethodField()
    can_reorder = serializers.SerializerMethodField()
    can_customer_cancel = serializers.SerializerMethodField()
    can_customer_chat = serializers.SerializerMethodField()

    class Meta:
        model = Order
        fields = (
            "id",
            "restaurant_id",
            "restaurant",
            "restaurant_name",
            "customer_name",
            "coupon_code",
            "status",
            "delivery_assignment_id",
            "delivery_partner",
            "delivery_status",
            "eta_minutes",
            "rider_latitude",
            "rider_longitude",
            "rider_current_location",
            "payment_status",
            "refunded_amount",
            "can_reorder",
            "can_customer_cancel",
            "can_customer_chat",
            "delivery_address_text",
            "subtotal",
            "discount_amount",
            "delivery_fee",
            "total",
            "created_at",
            "items",
        )

    def get_delivery_partner(self, obj):
        assignment = getattr(obj, "delivery_assignment", None)
        if assignment is None:
            return None
        return assignment.partner.get_full_name() or assignment.partner.username or assignment.partner.email

    def get_delivery_assignment_id(self, obj):
        assignment = getattr(obj, "delivery_assignment", None)
        return assignment.id if assignment is not None else None

    def get_customer_name(self, obj):
        user = obj.user
        return user.get_full_name() or user.username or user.email

    def get_delivery_status(self, obj):
        assignment = getattr(obj, "delivery_assignment", None)
        return assignment.status if assignment else None

    def get_payment_status(self, obj):
        try:
            return obj.payment.status
        except ObjectDoesNotExist:
            return None

    def get_refunded_amount(self, obj):
        try:
            payment = obj.payment
        except ObjectDoesNotExist:
            return "0.00"
        total = sum(
            refund.amount for refund in payment.refunds.filter(status="processed")
        )
        return f"{total:.2f}"

    def get_can_reorder(self, obj):
        return obj.items.filter(menu_item__isnull=False, menu_item__is_available=True).exists()

    def get_can_customer_cancel(self, obj):
        return obj.status in {Order.Status.PENDING_PAYMENT, Order.Status.PLACED}

    def get_can_customer_chat(self, obj):
        return obj.status in {
            Order.Status.CONFIRMED,
            Order.Status.PREPARING,
            Order.Status.PICKED_UP,
            Order.Status.OUT_FOR_DELIVERY,
        }

    def _tracking_metrics(self, obj):
        assignment = getattr(obj, "delivery_assignment", None)
        if assignment is None:
            return {}
        cached = getattr(assignment, "_tracking_metrics", None)
        if cached is None:
            cached = compute_assignment_tracking_metrics(assignment)
            assignment._tracking_metrics = cached
        return cached

    def get_eta_minutes(self, obj):
        metrics = self._tracking_metrics(obj)
        return metrics.get("eta_minutes")

    def get_rider_latitude(self, obj):
        metrics = self._tracking_metrics(obj)
        return metrics.get("rider_latitude")

    def get_rider_longitude(self, obj):
        metrics = self._tracking_metrics(obj)
        return metrics.get("rider_longitude")

    def get_rider_current_location(self, obj):
        metrics = self._tracking_metrics(obj)
        return metrics.get("rider_current_location")


class OrderStatusUpdateSerializer(serializers.Serializer):
    status = serializers.ChoiceField(choices=Order.Status.choices)


class OrderChatMessageSerializer(serializers.ModelSerializer):
    sender_name = serializers.SerializerMethodField()
    sender_role = serializers.CharField(source="sender.role", read_only=True)

    class Meta:
        model = OrderChatMessage
        fields = ("id", "order", "sender", "sender_name", "sender_role", "message", "created_at")
        read_only_fields = ("id", "order", "sender", "sender_name", "sender_role", "created_at")

    def get_sender_name(self, obj):
        return obj.sender.get_full_name() or obj.sender.username or obj.sender.email
