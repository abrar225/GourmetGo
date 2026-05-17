from decimal import Decimal

from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase

from apps.accounts.models import User
from apps.orders.models import Order
from apps.restaurants.models import Restaurant

from .models import Review


class ReviewAPITests(APITestCase):
    def setUp(self):
        self.user = User.objects.create_user(email="reviewer@example.com", password="StrongPassword123!")
        self.owner = User.objects.create_user(
            email="review-owner@example.com",
            password="StrongPassword123!",
            role=User.Role.RESTAURANT_OWNER,
        )
        self.restaurant = Restaurant.objects.create(
            owner=self.owner,
            name="Review Cafe",
            description="Cafe for reviews",
            address="90 Review Street",
        )
        self.address = self.user.addresses.create(
            label="Home",
            recipient_name="Review User",
            phone_number="+910000000000",
            line_1="90 Review Street",
            city="Mumbai",
            state="MH",
            postal_code="400001",
            is_default=True,
        )
        self.order = Order.objects.create(
            user=self.user,
            restaurant=self.restaurant,
            delivery_address=self.address,
            delivery_address_text="Review User, +910000000000, 90 Review Street, Mumbai, MH, 400001",
            status=Order.Status.DELIVERED,
            subtotal=Decimal("199.00"),
            total=Decimal("199.00"),
        )

    def test_customer_can_leave_review_after_delivered_order(self):
        self.client.force_authenticate(user=self.user)

        response = self.client.post(
            reverse("reviews:create"),
            {"restaurant": self.restaurant.id, "rating": 5, "comment": "Great food and quick delivery."},
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(Review.objects.count(), 1)

    def test_reviews_are_publicly_listed_for_restaurant(self):
        Review.objects.create(
            user=self.user,
            restaurant=self.restaurant,
            order=self.order,
            rating=4,
            comment="Solid meal.",
        )

        response = self.client.get(reverse("reviews:restaurant-list", args=[self.restaurant.id]))

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["count"], 1)
        self.assertEqual(response.data["results"][0]["rating"], 4)
