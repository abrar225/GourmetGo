from decimal import Decimal

from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase

from apps.accounts.models import User
from apps.coupons.models import Coupon
from apps.orders.models import Order
from apps.payments.models import Payment
from apps.restaurants.models import Category, DeliveryZone, MenuItem, Restaurant

from .models import CartItem


class CartFlowTests(APITestCase):
    def setUp(self):
        self.user = User.objects.create_user(email="cart@example.com", password="StrongPassword123!")
        self.client.force_authenticate(user=self.user)
        self.address = self.user.addresses.create(
            label="Home",
            recipient_name="Cart User",
            phone_number="+910000000000",
            line_1="12 Market Street",
            city="Mumbai",
            state="MH",
            postal_code="400001",
            is_default=True,
        )
        self.owner = User.objects.create_user(
            email="burger-owner@example.com",
            password="StrongPassword123!",
            role=User.Role.RESTAURANT_OWNER,
        )
        self.other_owner = User.objects.create_user(
            email="pizza-owner@example.com",
            password="StrongPassword123!",
            role=User.Role.RESTAURANT_OWNER,
        )

        burgers = Category.objects.create(name="Burgers")
        drinks = Category.objects.create(name="Drinks")

        self.restaurant = Restaurant.objects.create(
            owner=self.owner,
            name="Burger House",
            description="Loaded burgers and sides.",
            address="12 Market Street",
        )
        self.other_restaurant = Restaurant.objects.create(
            owner=self.other_owner,
            name="Pizza Plaza",
            description="Fresh pizza.",
            address="34 High Street",
        )
        DeliveryZone.objects.create(
            restaurant=self.restaurant,
            name="South Mumbai",
            postal_codes="400001, 400002",
            delivery_fee=Decimal("40.00"),
            free_delivery_threshold=Decimal("800.00"),
        )
        self.burger = MenuItem.objects.create(
            restaurant=self.restaurant,
            category=burgers,
            name="Classic Burger",
            price=Decimal("249.00"),
        )
        self.fries = MenuItem.objects.create(
            restaurant=self.restaurant,
            category=drinks,
            name="Loaded Fries",
            price=Decimal("149.00"),
        )
        self.pizza = MenuItem.objects.create(
            restaurant=self.other_restaurant,
            category=burgers,
            name="Pepperoni Pizza",
            price=Decimal("399.00"),
        )

    def test_user_can_add_item_and_view_cart(self):
        add_response = self.client.post(
            reverse("cart:add-item"),
            {"menu_item_id": self.burger.id, "quantity": 2},
            format="json",
        )
        cart_response = self.client.get(reverse("cart:detail"))

        self.assertEqual(add_response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(cart_response.status_code, status.HTTP_200_OK)
        self.assertEqual(cart_response.data["total_items"], 2)
        self.assertEqual(cart_response.data["total_amount"], "498.00")

    def test_cart_rejects_items_from_multiple_restaurants(self):
        self.client.post(
            reverse("cart:add-item"),
            {"menu_item_id": self.burger.id, "quantity": 1},
            format="json",
        )

        response = self.client.post(
            reverse("cart:add-item"),
            {"menu_item_id": self.pizza.id, "quantity": 1},
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("error", response.data)
        self.assertIn("menu_item_id", response.data["error"]["details"])

    def test_checkout_creates_order_and_clears_cart(self):
        self.client.post(reverse("cart:add-item"), {"menu_item_id": self.burger.id, "quantity": 2}, format="json")
        self.client.post(reverse("cart:add-item"), {"menu_item_id": self.fries.id, "quantity": 1}, format="json")

        response = self.client.post(
            reverse("cart:checkout"),
            {"address_id": self.address.id},
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(Order.objects.count(), 1)
        self.assertEqual(Order.objects.first().items.count(), 2)
        self.assertEqual(Order.objects.first().status, Order.Status.PLACED)
        self.assertEqual(Order.objects.first().delivery_fee, Decimal("40.00"))
        self.assertEqual(Order.objects.first().total, Decimal("687.00"))
        self.assertEqual(Payment.objects.count(), 1)
        self.assertEqual(Payment.objects.first().provider, Payment.Provider.MANUAL)
        self.assertEqual(CartItem.objects.count(), 0)

    def test_checkout_with_upi_keeps_order_pending_payment(self):
        self.client.post(reverse("cart:add-item"), {"menu_item_id": self.burger.id, "quantity": 1}, format="json")

        response = self.client.post(
            reverse("cart:checkout"),
            {"address_id": self.address.id, "payment_method": "upi"},
            format="json",
        )

        order = Order.objects.first()
        payment = Payment.objects.get(order=order)

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(order.status, Order.Status.PENDING_PAYMENT)
        self.assertEqual(payment.provider, Payment.Provider.RAZORPAY)
        self.assertEqual(payment.status, Payment.Status.PENDING)

    def test_checkout_applies_coupon_discount(self):
        coupon = Coupon.objects.create(
            code="BURGER100",
            title="Burger Discount",
            restaurant=self.restaurant,
            discount_type=Coupon.DiscountType.FLAT,
            discount_value=Decimal("100.00"),
            min_order_value=Decimal("400.00"),
        )
        self.client.post(reverse("cart:add-item"), {"menu_item_id": self.burger.id, "quantity": 2}, format="json")

        response = self.client.post(
            reverse("cart:checkout"),
            {"address_id": self.address.id, "coupon_code": coupon.code},
            format="json",
        )

        order = Order.objects.first()

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(order.coupon.code, coupon.code)
        self.assertEqual(order.discount_amount, Decimal("100.00"))
        self.assertEqual(order.delivery_fee, Decimal("40.00"))
        self.assertEqual(order.total, Decimal("438.00"))

    def test_checkout_rejects_unserviceable_address(self):
        non_serviceable_address = self.user.addresses.create(
            label="Office",
            recipient_name="Cart User",
            phone_number="+910000000000",
            line_1="77 Remote Street",
            city="Pune",
            state="MH",
            postal_code="411001",
            is_default=False,
        )
        self.client.post(reverse("cart:add-item"), {"menu_item_id": self.burger.id, "quantity": 1}, format="json")

        response = self.client.post(
            reverse("cart:checkout"),
            {"address_id": non_serviceable_address.id},
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("address_id", response.data["error"]["details"])
