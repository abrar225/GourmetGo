from decimal import Decimal

from django.db import transaction
from rest_framework import generics, permissions, status
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.coupons.models import Coupon, CouponRedemption
from apps.orders.models import Order, OrderItem
from apps.orders.serializers import OrderSerializer
from apps.payments.models import Payment
from apps.restaurants.models import MenuItem
from gourme_go.realtime import publish_order_event

from .models import Cart, CartItem
from .serializers import CartAddItemSerializer, CartItemSerializer, CartSerializer, CheckoutSerializer


def get_or_create_cart(user):
    cart, _ = Cart.objects.get_or_create(user=user)
    return cart


def get_cart_subtotal(cart_items):
    return sum((item.menu_item.price * item.quantity for item in cart_items), Decimal("0.00"))


def validate_coupon_for_checkout(*, user, restaurant, subtotal, coupon_code):
    if not coupon_code:
        return None, Decimal("0.00")

    coupon = Coupon.objects.filter(code__iexact=coupon_code.strip()).first()
    if coupon is None or not coupon.is_currently_active():
        raise ValidationError({"coupon_code": "This coupon is invalid or inactive."})
    if subtotal < coupon.min_order_value:
        raise ValidationError({"coupon_code": "This order does not meet the minimum value for the coupon."})
    if coupon.restaurant_id and coupon.restaurant_id != restaurant.id:
        raise ValidationError({"coupon_code": "This coupon is not valid for the selected restaurant."})
    if coupon.usage_limit is not None and coupon.redemptions.count() >= coupon.usage_limit:
        raise ValidationError({"coupon_code": "This coupon has reached its usage limit."})
    if coupon.redemptions.filter(user=user).count() >= coupon.per_user_limit:
        raise ValidationError({"coupon_code": "You have already used this coupon the maximum number of times."})

    return coupon, coupon.calculate_discount(subtotal)


def get_delivery_fee_for_checkout(*, restaurant, address, subtotal):
    try:
        return restaurant.get_delivery_fee_for_address(address=address, subtotal=subtotal)
    except ValueError as exc:
        raise ValidationError({"address_id": str(exc)}) from exc


class CartDetailView(generics.RetrieveAPIView):
    serializer_class = CartSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_object(self):
        cart = get_or_create_cart(self.request.user)
        return Cart.objects.prefetch_related("items__menu_item__restaurant", "items__menu_item__category").get(
            pk=cart.pk
        )


class CartItemCreateView(generics.CreateAPIView):
    serializer_class = CartAddItemSerializer
    permission_classes = [permissions.IsAuthenticated]

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        cart = get_or_create_cart(request.user)
        menu_item = serializer.validated_data["menu_item"]
        quantity = serializer.validated_data["quantity"]
        existing_restaurant_ids = set(cart.items.values_list("menu_item__restaurant_id", flat=True))

        if existing_restaurant_ids and menu_item.restaurant_id not in existing_restaurant_ids:
            raise ValidationError({"menu_item_id": "Cart can only contain items from one restaurant at a time."})

        cart_item, created = CartItem.objects.get_or_create(
            cart=cart,
            menu_item=menu_item,
            defaults={"quantity": quantity},
        )
        if not created:
            cart_item.quantity += quantity
            cart_item.save(update_fields=["quantity", "updated_at"])

        response_serializer = CartItemSerializer(cart_item)
        return Response(response_serializer.data, status=status.HTTP_201_CREATED)


class CartItemUpdateView(generics.UpdateAPIView):
    serializer_class = CartItemSerializer
    permission_classes = [permissions.IsAuthenticated]
    http_method_names = ["patch"]

    def get_queryset(self):
        return CartItem.objects.filter(cart__user=self.request.user).select_related("menu_item__restaurant", "menu_item__category")


class CartItemDeleteView(generics.DestroyAPIView):
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        return CartItem.objects.filter(cart__user=self.request.user)


class CheckoutView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    @transaction.atomic
    def post(self, request):
        serializer = CheckoutSerializer(data=request.data, context={"request": request})
        serializer.is_valid(raise_exception=True)

        cart = get_or_create_cart(request.user)
        cart_items = list(
            cart.items.select_related("menu_item__restaurant").filter(menu_item__is_available=True)
        )

        if not cart_items:
            raise ValidationError({"cart": "Your cart is empty."})

        restaurant = cart_items[0].menu_item.restaurant
        subtotal = get_cart_subtotal(cart_items)
        coupon, discount_amount = validate_coupon_for_checkout(
            user=request.user,
            restaurant=restaurant,
            subtotal=subtotal,
            coupon_code=serializer.validated_data.get("coupon_code", ""),
        )
        delivery_fee, _zone = get_delivery_fee_for_checkout(
            restaurant=restaurant,
            address=serializer.validated_data["address"],
            subtotal=subtotal - discount_amount,
        )
        total = subtotal - discount_amount + delivery_fee
        payment_method = serializer.validated_data.get("payment_method", CheckoutSerializer.PaymentMethod.COD)
        is_upi_payment = payment_method == CheckoutSerializer.PaymentMethod.UPI
        order_status = Order.Status.PENDING_PAYMENT if is_upi_payment else Order.Status.PLACED

        order = Order.objects.create(
            user=request.user,
            restaurant=restaurant,
            coupon=coupon,
            delivery_address=serializer.validated_data["address"],
            delivery_address_text=", ".join(
                filter(
                    None,
                    [
                        serializer.validated_data["address"].recipient_name,
                        serializer.validated_data["address"].phone_number,
                        serializer.validated_data["address"].line_1,
                        serializer.validated_data["address"].line_2,
                        serializer.validated_data["address"].landmark,
                        serializer.validated_data["address"].city,
                        serializer.validated_data["address"].state,
                        serializer.validated_data["address"].postal_code,
                    ],
                )
            ),
            subtotal=subtotal,
            discount_amount=discount_amount,
            delivery_fee=delivery_fee,
            total=total,
            status=order_status,
        )

        OrderItem.objects.bulk_create(
            [
                OrderItem(
                    order=order,
                    menu_item=item.menu_item,
                    menu_item_name=item.menu_item.name,
                    quantity=item.quantity,
                    unit_price=item.menu_item.price,
                    total_price=item.menu_item.price * item.quantity,
                )
                for item in cart_items
            ]
        )

        cart.items.all().delete()

        if coupon is not None:
            CouponRedemption.objects.create(
                coupon=coupon,
                user=request.user,
                order=order,
                discount_amount=discount_amount,
            )

        Payment.objects.create(
            order=order,
            provider=Payment.Provider.RAZORPAY if is_upi_payment else Payment.Provider.MANUAL,
            status=Payment.Status.PENDING,
            amount=total,
            transaction_reference=f"{payment_method}-{order.id}",
        )

        publish_order_event(
            order=order,
            event_type="order_created",
            payload={
                "status": order.status,
                "payment_method": payment_method,
            },
        )

        return Response(OrderSerializer(order).data, status=status.HTTP_201_CREATED)
