from rest_framework import serializers

from .models import Coupon


class CouponSerializer(serializers.ModelSerializer):
    restaurant_name = serializers.CharField(source="restaurant.name", read_only=True)

    class Meta:
        model = Coupon
        fields = (
            "id",
            "code",
            "title",
            "description",
            "restaurant_name",
            "discount_type",
            "discount_value",
            "min_order_value",
            "max_discount_amount",
        )


class CouponValidateSerializer(serializers.Serializer):
    code = serializers.CharField(max_length=32)
