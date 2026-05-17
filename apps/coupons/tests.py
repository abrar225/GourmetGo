from decimal import Decimal

from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase

from apps.accounts.models import User
from apps.restaurants.models import Category, MenuItem, Restaurant

from .models import Coupon


class CouponAPITests(APITestCase):
    def setUp(self):
        self.user = User.objects.create_user(email="coupon-user@example.com", password="StrongPassword123!")
        self.owner = User.objects.create_user(
            email="coupon-owner@example.com",
            password="StrongPassword123!",
            role=User.Role.RESTAURANT_OWNER,
        )
        self.restaurant = Restaurant.objects.create(
            owner=self.owner,
            name="Discount Diner",
            description="Restaurant with offers",
            address="22 Offer Road",
        )
        self.category = Category.objects.create(name="Wraps")
        self.menu_item = MenuItem.objects.create(
            restaurant=self.restaurant,
            category=self.category,
            name="Veg Wrap",
            price=Decimal("250.00"),
        )
        self.user.addresses.create(
            label="Home",
            recipient_name="Coupon User",
            phone_number="+910000000000",
            line_1="22 Offer Road",
            city="Mumbai",
            state="MH",
            postal_code="400001",
            is_default=True,
        )
        self.coupon = Coupon.objects.create(
            code="SAVE50",
            title="Save Fifty",
            restaurant=self.restaurant,
            discount_type=Coupon.DiscountType.FLAT,
            discount_value=Decimal("50.00"),
            min_order_value=Decimal("200.00"),
        )

    def test_customer_can_validate_coupon_against_cart(self):
        self.client.force_authenticate(user=self.user)
        self.client.post(
            reverse("cart:add-item"),
            {"menu_item_id": self.menu_item.id, "quantity": 1},
            format="json",
        )

        response = self.client.post(
            reverse("coupons:validate"),
            {"code": self.coupon.code},
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["discount_amount"], "50.00")
        self.assertEqual(response.data["total"], "200.00")
