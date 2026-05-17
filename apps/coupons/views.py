from decimal import Decimal

from rest_framework import generics, permissions, status
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.cart.models import CartItem

from .models import Coupon
from .serializers import CouponSerializer, CouponValidateSerializer


def get_user_cart_context(user):
    items = list(
        CartItem.objects.filter(cart__user=user).select_related("menu_item__restaurant")
    )
    subtotal = sum((item.menu_item.price * item.quantity for item in items), Decimal("0.00"))
    restaurant = items[0].menu_item.restaurant if items else None
    return items, subtotal, restaurant


class ActiveCouponListView(generics.ListAPIView):
    serializer_class = CouponSerializer
    permission_classes = [permissions.AllowAny]

    def get_queryset(self):
        return [coupon for coupon in Coupon.objects.select_related("restaurant").all() if coupon.is_currently_active()]


class CouponValidateView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        serializer = CouponValidateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        items, subtotal, restaurant = get_user_cart_context(request.user)
        if not items:
            raise ValidationError({"cart": "Add items to your cart before validating a coupon."})

        coupon = Coupon.objects.filter(code__iexact=serializer.validated_data["code"].strip()).first()
        if coupon is None or not coupon.is_currently_active():
            raise ValidationError({"code": "This coupon is invalid or inactive."})
        if subtotal < coupon.min_order_value:
            raise ValidationError({"code": "This cart does not meet the coupon minimum order value."})
        if coupon.restaurant_id and coupon.restaurant_id != restaurant.id:
            raise ValidationError({"code": "This coupon is not valid for your current cart."})
        if coupon.usage_limit is not None and coupon.redemptions.count() >= coupon.usage_limit:
            raise ValidationError({"code": "This coupon has reached its usage limit."})
        if coupon.redemptions.filter(user=request.user).count() >= coupon.per_user_limit:
            raise ValidationError({"code": "You have already used this coupon the maximum number of times."})

        discount_amount = coupon.calculate_discount(subtotal)
        return Response(
            {
                "code": coupon.code,
                "discount_amount": f"{discount_amount:.2f}",
                "subtotal": f"{subtotal:.2f}",
                "total": f"{(subtotal - discount_amount):.2f}",
            },
            status=status.HTTP_200_OK,
        )
