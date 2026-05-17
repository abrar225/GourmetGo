from decimal import Decimal
from io import BytesIO
import tempfile
from datetime import datetime
from unittest.mock import patch

from django.core.files.uploadedfile import SimpleUploadedFile
from django.urls import reverse
from django.test import override_settings
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APITestCase
from PIL import Image

from apps.accounts.models import User
from apps.orders.models import Order, OrderItem
from apps.payments.models import Payment, Settlement, SettlementReconEntry

from .models import (
    Category,
    CuisineTag,
    DeliveryZone,
    MenuItem,
    Restaurant,
    RestaurantOperatingHour,
    RestaurantOwnerProfile,
)

def image_upload(name="sample.png"):
    buffer = BytesIO()
    Image.new("RGB", (4, 4), color=(255, 107, 53)).save(buffer, format="PNG")
    return SimpleUploadedFile(name, buffer.getvalue(), content_type="image/png")


class RestaurantAPITests(APITestCase):
    def setUp(self):
        self.owner = User.objects.create_user(
            email="owner@example.com",
            password="StrongPassword123!",
            role=User.Role.RESTAURANT_OWNER,
        )
        RestaurantOwnerProfile.objects.create(
            user=self.owner,
            business_name="Burger House Ops",
            verification_status=RestaurantOwnerProfile.VerificationStatus.APPROVED,
            is_onboarding_complete=True,
        )
        self.cuisine_tag = CuisineTag.objects.create(name="Fast Food")
        self.category = Category.objects.create(name="Burgers")
        self.restaurant = Restaurant.objects.create(
            owner=self.owner,
            name="Burger House",
            cuisine="American",
            description="Loaded burgers and sides.",
            address="12 Market Street",
            latitude=Decimal("18.938800"),
            longitude=Decimal("72.835400"),
            phone_number="+91-9999999999",
        )
        self.restaurant.cuisine_tags.add(self.cuisine_tag)
        self.operating_hour = RestaurantOperatingHour.objects.create(
            restaurant=self.restaurant,
            day_of_week=RestaurantOperatingHour.DayOfWeek.MONDAY,
            opens_at="09:00",
            closes_at="23:00",
        )
        self.delivery_zone = DeliveryZone.objects.create(
            restaurant=self.restaurant,
            name="South Mumbai",
            postal_codes="400001, 400002",
            delivery_fee=Decimal("40.00"),
            free_delivery_threshold=Decimal("500.00"),
        )
        self.menu_item = MenuItem.objects.create(
            restaurant=self.restaurant,
            category=self.category,
            name="Classic Burger",
            description="Beef patty with cheese.",
            price=Decimal("249.00"),
        )

    def test_restaurant_list_is_public(self):
        response = self.client.get(reverse("restaurants:list"))

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["count"], 1)
        self.assertEqual(response.data["results"][0]["name"], self.restaurant.name)
        self.assertEqual(response.data["results"][0]["cuisine_tags"][0]["name"], self.cuisine_tag.name)

    def test_versioned_restaurant_list_is_public(self):
        response = self.client.get("/api/restaurants/")

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["count"], 1)

    def test_restaurant_detail_includes_basic_information(self):
        response = self.client.get(reverse("restaurants:detail", args=[self.restaurant.id]))

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["name"], self.restaurant.name)
        self.assertEqual(response.data["address"], self.restaurant.address)
        self.assertEqual(response.data["delivery_zones"][0]["name"], self.delivery_zone.name)

    def test_restaurant_menu_lists_available_items(self):
        response = self.client.get(reverse("restaurants:menu", args=[self.restaurant.id]))

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["count"], 1)
        self.assertEqual(response.data["results"][0]["name"], self.menu_item.name)

    def test_admin_can_list_all_restaurants_including_inactive(self):
        admin_user = User.objects.create_superuser(
            email="restaurant-admin@example.com",
            password="StrongPassword123!",
        )
        Restaurant.objects.create(
            owner=self.owner,
            name="Inactive Spot",
            cuisine="Indian",
            address="Closed Street 1",
            is_active=False,
        )
        self.client.force_authenticate(user=admin_user)

        response = self.client.get(reverse("restaurants:admin-list"))

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["count"], 2)
        self.assertIn("owner_name", response.data["results"][0])
        self.assertIn("is_active", response.data["results"][0])

    @patch("apps.restaurants.models.timezone.now")
    def test_restaurant_list_supports_search_and_filters(self, mock_now):
        mock_now.return_value = timezone.make_aware(datetime(2026, 4, 20, 12, 0, 0))
        response = self.client.get(
            reverse("restaurants:list"),
            {
                "q": "burger",
                "cuisine_tag": self.cuisine_tag.slug,
                "category": self.category.slug,
                "postal_code": "400001",
                "open_now": "true",
            },
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["count"], 1)
        self.assertEqual(response.data["results"][0]["id"], self.restaurant.id)

    def test_restaurant_list_can_filter_by_live_location_radius(self):
        Restaurant.objects.create(
            owner=self.owner,
            name="Far Away Bites",
            cuisine="Fusion",
            description="Far restaurant",
            address="Ahmedabad",
            latitude=Decimal("23.022500"),
            longitude=Decimal("72.571400"),
            is_active=True,
        )

        response = self.client.get(
            reverse("restaurants:list"),
            {"lat": "18.938800", "lng": "72.835400", "radius_km": "20"},
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["count"], 1)
        self.assertEqual(response.data["results"][0]["name"], "Burger House")
        self.assertIsNotNone(response.data["results"][0]["distance_km"])

    def test_owner_can_manage_restaurant_and_menu(self):
        self.client.force_authenticate(user=self.owner)
        create_restaurant = self.client.post(
            reverse("restaurants:manage-list"),
            {
                "name": "Pasta Point",
                "cuisine": "Italian",
                "description": "Fresh pasta.",
                "address": "21 Food Lane",
                "phone_number": "+910000000001",
                "average_prep_time": 25,
                "is_active": True,
            },
            format="json",
        )
        restaurant_id = create_restaurant.data["id"]
        create_menu = self.client.post(
            reverse("restaurants:manage-menu-list", args=[restaurant_id]),
            {
                "category": self.category.id,
                "name": "Arrabbiata",
                "description": "Spicy red sauce pasta",
                "price": "299.00",
                "is_available": True,
            },
            format="json",
        )

        self.assertEqual(create_restaurant.status_code, status.HTTP_201_CREATED)
        self.assertEqual(create_menu.status_code, status.HTTP_201_CREATED)
        self.assertEqual(Restaurant.objects.filter(owner=self.owner).count(), 2)

    def test_owner_uploads_compressed_restaurant_and_menu_images(self):
        self.client.force_authenticate(user=self.owner)

        with tempfile.TemporaryDirectory() as media_root, self.settings(MEDIA_ROOT=media_root):
            restaurant_response = self.client.patch(
                reverse("restaurants:manage-detail", args=[self.restaurant.id]),
                {
                    "logo_image": image_upload("logo.png"),
                    "cover_image": image_upload("cover.png"),
                },
                format="multipart",
            )
            self.restaurant.refresh_from_db()

            menu_response = self.client.post(
                reverse("restaurants:manage-menu-list", args=[self.restaurant.id]),
                {
                    "name": "Uploaded Sandwich",
                    "description": "Has a compressed image.",
                    "price": "199.00",
                    "is_available": True,
                    "image": image_upload("sandwich.png"),
                },
                format="multipart",
            )

        menu_item = MenuItem.objects.get(name="Uploaded Sandwich")
        self.assertEqual(restaurant_response.status_code, status.HTTP_200_OK)
        self.assertEqual(menu_response.status_code, status.HTTP_201_CREATED)
        self.assertIn(f"gourmego/restaurants/{self.restaurant.id}/brand/logo/", self.restaurant.logo_image.name)
        self.assertIn(f"gourmego/restaurants/{self.restaurant.id}/brand/cover/", self.restaurant.cover_image.name)
        self.assertIn(f"gourmego/restaurants/{self.restaurant.id}/menu-items/", menu_item.image.name)
        self.assertTrue(self.restaurant.logo_image.name.endswith(".webp"))
        self.assertTrue(self.restaurant.cover_image.name.endswith(".webp"))
        self.assertTrue(menu_item.image.name.endswith(".webp"))

    def test_owner_can_manage_operating_hours_and_delivery_zones(self):
        self.client.force_authenticate(user=self.owner)

        hours_response = self.client.post(
            reverse("restaurants:manage-operating-hours-list", args=[self.restaurant.id]),
            {
                "day_of_week": RestaurantOperatingHour.DayOfWeek.TUESDAY,
                "opens_at": "10:00",
                "closes_at": "22:00",
                "is_closed": False,
            },
            format="json",
        )
        zone_response = self.client.post(
            reverse("restaurants:manage-delivery-zones-list", args=[self.restaurant.id]),
            {
                "name": "Central Mumbai",
                "postal_codes": "400003, 400004",
                "delivery_fee": "55.00",
                "min_order_value": "199.00",
                "free_delivery_threshold": "699.00",
                "is_active": True,
            },
            format="json",
        )

        self.assertEqual(hours_response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(zone_response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(self.restaurant.operating_hours.count(), 2)
        self.assertEqual(self.restaurant.delivery_zones.count(), 2)

    @override_settings(TOMTOM_API_KEY="tomtom-test-key")
    @patch("apps.restaurants.views.requests.get")
    def test_google_nearby_restaurants_endpoint_returns_top_results(self, mock_get):
        mock_get.return_value.json.return_value = {
            "results": [
                {
                    "id": "abc123",
                    "poi": {"name": "Nearby Bistro", "category": "restaurant"},
                    "address": {"freeformAddress": "11 Sea Face Road"},
                    "point": {"lat": 18.95, "lon": 72.82},
                    "openingHours": {"isOpen": True},
                    "price": 2,
                    "rating": 920,
                    "score": 4.4,
                }
            ],
        }
        mock_get.return_value.raise_for_status.return_value = None

        response = self.client.get(
            reverse("restaurants:nearby-google"),
            {"lat": "18.9388", "lng": "72.8354"},
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["source"], "tomtom")
        self.assertEqual(len(response.data["results"]), 1)
        self.assertEqual(response.data["results"][0]["name"], "Nearby Bistro")

    def test_customer_can_complete_restaurant_owner_onboarding(self):
        customer = User.objects.create_user(
            email="new-owner@example.com",
            password="StrongPassword123!",
            role=User.Role.CUSTOMER,
        )
        self.client.force_authenticate(user=customer)

        response = self.client.post(
            reverse("restaurants:owner-onboarding"),
            {
                "business_name": "Spice Studio Foods",
                "legal_name": "Spice Studio Foods LLP",
                "support_email": "owners@spicestudio.test",
                "support_phone": "+910000000123",
                "tax_id": "GSTIN1234",
                "restaurant_name": "Spice Studio",
                "cuisine": "Indian",
                "description": "Chef-led Indian bowls.",
                "address": "88 Startup Avenue",
                "phone_number": "+910000000124",
                "average_prep_time": 20,
            },
            format="json",
        )

        customer.refresh_from_db()

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(customer.role, User.Role.RESTAURANT_OWNER)
        self.assertEqual(customer.owned_restaurants.count(), 1)
        self.assertTrue(customer.restaurant_owner_profile.is_onboarding_complete)

    def _create_vendor_metric_order(self, *, restaurant=None, status=Order.Status.DELIVERED, total="300.00"):
        customer = User.objects.create_user(email=f"metric-customer-{status}-{total}@example.com", password="StrongPassword123!")
        restaurant = restaurant or self.restaurant
        order = Order.objects.create(
            user=customer,
            restaurant=restaurant,
            status=status,
            subtotal=Decimal(total),
            total=Decimal(total),
            delivery_fee=Decimal("0.00"),
        )
        OrderItem.objects.create(
            order=order,
            menu_item=self.menu_item if restaurant == self.restaurant else None,
            menu_item_name="Classic Burger",
            quantity=2,
            unit_price=Decimal("100.00"),
            total_price=Decimal("200.00"),
        )
        return order

    def test_owner_can_read_restaurant_analytics(self):
        self._create_vendor_metric_order(total="300.00")
        self._create_vendor_metric_order(status=Order.Status.PLACED, total="120.00")
        self.client.force_authenticate(user=self.owner)

        response = self.client.get(reverse("restaurants:manage-analytics", args=[self.restaurant.id]))

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["completed_order_count"], 1)
        self.assertEqual(response.data["gross_revenue"], "300.00")
        self.assertEqual(response.data["average_ticket_size"], "300.00")
        self.assertEqual(response.data["top_items"][0]["name"], "Classic Burger")
        self.assertEqual(response.data["top_items"][0]["revenue"], "200.00")
        self.assertEqual(response.data["daily_revenue"][0]["orders"], 1)

    @override_settings(VENDOR_PLATFORM_FEE_RATE=0.15)
    def test_owner_can_read_restaurant_financial_summary(self):
        order = self._create_vendor_metric_order(total="300.00")
        self._create_vendor_metric_order(status=Order.Status.CONFIRMED, total="100.00")
        payment = Payment.objects.create(
            order=order,
            provider=Payment.Provider.MANUAL,
            status=Payment.Status.SUCCEEDED,
            amount=order.total,
            transaction_reference="metric-payment-1",
        )
        settlement = Settlement.objects.create(provider_settlement_id="setl_metric_1", status="processed", amount="255.00")
        SettlementReconEntry.objects.create(
            settlement=settlement,
            entity_type="payment",
            entity_id="pay_metric_1",
            amount="255.00",
            credit="255.00",
            payment=payment,
            order=order,
        )
        self.client.force_authenticate(user=self.owner)

        response = self.client.get(reverse("restaurants:manage-financial-summary", args=[self.restaurant.id]))

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["payout_balance"], "255.00")
        self.assertEqual(response.data["pending_earnings"], "85.00")
        self.assertEqual(response.data["platform_fee_amount"], "45.00")
        self.assertEqual(response.data["ledger"][0]["reference"], "setl_metric_1")

    def test_admin_can_read_any_restaurant_metrics(self):
        admin_user = User.objects.create_superuser(email="metrics-admin@example.com", password="StrongPassword123!")
        self._create_vendor_metric_order(total="300.00")
        self.client.force_authenticate(user=admin_user)

        response = self.client.get(reverse("restaurants:manage-analytics", args=[self.restaurant.id]))

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["restaurant_id"], self.restaurant.id)

    def test_owner_cannot_read_other_restaurant_metrics(self):
        other_owner = User.objects.create_user(
            email="other-owner@example.com",
            password="StrongPassword123!",
            role=User.Role.RESTAURANT_OWNER,
        )
        RestaurantOwnerProfile.objects.create(
            user=other_owner,
            business_name="Other Foods",
            verification_status=RestaurantOwnerProfile.VerificationStatus.APPROVED,
            is_onboarding_complete=True,
        )
        self.client.force_authenticate(user=other_owner)

        response = self.client.get(reverse("restaurants:manage-analytics", args=[self.restaurant.id]))

        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_empty_metrics_return_zeroes(self):
        empty_restaurant = Restaurant.objects.create(
            owner=self.owner,
            name="Empty Metrics Cafe",
            cuisine="Cafe",
            address="No Orders Road",
        )
        self.client.force_authenticate(user=self.owner)

        response = self.client.get(reverse("restaurants:manage-financial-summary", args=[empty_restaurant.id]))

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["payout_balance"], "0.00")
        self.assertEqual(response.data["ledger"], [])

    def test_admin_can_deactivate_and_reactivate_restaurant(self):
        admin_user = User.objects.create_superuser(email="restaurant-actions-admin@example.com", password="StrongPassword123!")
        self.client.force_authenticate(user=admin_user)

        deactivate_response = self.client.post(
            reverse("restaurants:admin-action", args=[self.restaurant.id]),
            {"action": "deactivate"},
            format="json",
        )
        self.restaurant.refresh_from_db()

        self.assertEqual(deactivate_response.status_code, status.HTTP_200_OK)
        self.assertFalse(self.restaurant.is_active)

        activate_response = self.client.post(
            reverse("restaurants:admin-action", args=[self.restaurant.id]),
            {"action": "activate"},
            format="json",
        )
        self.restaurant.refresh_from_db()

        self.assertEqual(activate_response.status_code, status.HTTP_200_OK)
        self.assertTrue(self.restaurant.is_active)

    def test_admin_can_delete_restaurant_without_orders(self):
        admin_user = User.objects.create_superuser(email="restaurant-delete-admin@example.com", password="StrongPassword123!")
        self.client.force_authenticate(user=admin_user)

        response = self.client.post(
            reverse("restaurants:admin-action", args=[self.restaurant.id]),
            {"action": "delete"},
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_204_NO_CONTENT)
        self.assertFalse(Restaurant.objects.filter(id=self.restaurant.id).exists())
