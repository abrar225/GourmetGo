from decimal import Decimal

from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase

from apps.accounts.models import User
from apps.cart.models import CartItem
from apps.restaurants.models import MenuItem, Restaurant, RestaurantOwnerProfile

from .models import Order, OrderChatMessage, OrderItem


class OrderAPITests(APITestCase):
    def setUp(self):
        self.user = User.objects.create_user(email="orders@example.com", password="StrongPassword123!")
        self.client.force_authenticate(user=self.user)
        self.owner = User.objects.create_user(
            email="owner-orders@example.com",
            password="StrongPassword123!",
            role=User.Role.RESTAURANT_OWNER,
        )
        RestaurantOwnerProfile.objects.create(
            user=self.owner,
            business_name="Order Diner Ops",
            verification_status=RestaurantOwnerProfile.VerificationStatus.APPROVED,
            is_onboarding_complete=True,
        )
        self.restaurant = Restaurant.objects.create(
            owner=self.owner,
            name="Order Diner",
            description="Test restaurant",
            address="90 Central Ave",
        )
        self.menu_item = MenuItem.objects.create(
            restaurant=self.restaurant,
            name="Pasta",
            description="Fresh pasta",
            price=Decimal("349.00"),
        )
        self.address = self.user.addresses.create(
            label="Home",
            recipient_name="Orders User",
            phone_number="+910000000000",
            line_1="90 Central Ave",
            city="Mumbai",
            state="MH",
            postal_code="400001",
            is_default=True,
        )
        self.order = Order.objects.create(
            user=self.user,
            restaurant=self.restaurant,
            delivery_address=self.address,
            delivery_address_text="Orders User, +910000000000, 90 Central Ave, Mumbai, MH, 400001",
            status=Order.Status.PLACED,
            subtotal=Decimal("349.00"),
            total=Decimal("349.00"),
        )
        OrderItem.objects.create(
            order=self.order,
            menu_item=self.menu_item,
            menu_item_name="Pasta",
            quantity=1,
            unit_price=Decimal("349.00"),
            total_price=Decimal("349.00"),
        )

    def test_user_can_list_their_orders(self):
        response = self.client.get(reverse("orders:list"))

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["count"], 1)
        self.assertEqual(response.data["results"][0]["id"], self.order.id)
        self.assertEqual(
            response.data["results"][0]["customer_name"],
            self.user.get_full_name() or self.user.username or self.user.email,
        )

    def test_user_can_view_single_order(self):
        response = self.client.get(reverse("orders:detail", args=[self.order.id]))

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["items"][0]["menu_item_name"], "Pasta")

    def test_customer_can_cancel_order(self):
        response = self.client.post(reverse("orders:cancel", args=[self.order.id]), format="json")

        self.order.refresh_from_db()

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(self.order.status, Order.Status.CANCELLED)

    def test_customer_cannot_cancel_confirmed_order(self):
        self.order.status = Order.Status.CONFIRMED
        self.order.save(update_fields=["status", "updated_at"])

        response = self.client.post(reverse("orders:cancel", args=[self.order.id]), format="json")

        self.order.refresh_from_db()
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(self.order.status, Order.Status.CONFIRMED)

    def test_restaurant_owner_can_advance_order_status(self):
        self.client.force_authenticate(user=self.owner)

        restaurant_list_response = self.client.get(reverse("orders:restaurant-list", args=[self.restaurant.id]))
        confirm_response = self.client.post(
            reverse("orders:status-update", args=[self.order.id]),
            {"status": Order.Status.CONFIRMED},
            format="json",
        )

        self.order.refresh_from_db()

        self.assertEqual(restaurant_list_response.status_code, status.HTTP_200_OK)
        self.assertEqual(restaurant_list_response.data["count"], 1)
        self.assertEqual(confirm_response.status_code, status.HTTP_200_OK)
        self.assertEqual(self.order.status, Order.Status.CONFIRMED)

    def test_restaurant_owner_can_cancel_preparing_order(self):
        self.client.force_authenticate(user=self.owner)
        self.order.status = Order.Status.PREPARING
        self.order.save(update_fields=["status", "updated_at"])

        cancel_response = self.client.post(
            reverse("orders:status-update", args=[self.order.id]),
            {"status": Order.Status.CANCELLED},
            format="json",
        )

        self.order.refresh_from_db()
        self.assertEqual(cancel_response.status_code, status.HTTP_200_OK)
        self.assertEqual(self.order.status, Order.Status.CANCELLED)

    def test_customer_can_reorder_previous_items_into_cart(self):
        response = self.client.post(reverse("orders:reorder", args=[self.order.id]), format="json")

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["total_items"], 1)
        self.assertEqual(CartItem.objects.filter(cart__user=self.user).count(), 1)

    def test_customer_and_restaurant_can_chat_when_order_is_preparing(self):
        self.order.status = Order.Status.PREPARING
        self.order.save(update_fields=["status", "updated_at"])

        customer_message = "Please pack less spicy."
        response = self.client.post(
            reverse("orders:chat", args=[self.order.id]),
            {"message": customer_message},
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(response.data["message"], customer_message)
        self.assertEqual(OrderChatMessage.objects.filter(order=self.order).count(), 1)

        self.client.force_authenticate(user=self.owner)
        vendor_response = self.client.post(
            reverse("orders:chat", args=[self.order.id]),
            {"message": "Noted, updating the kitchen now."},
            format="json",
        )
        self.assertEqual(vendor_response.status_code, status.HTTP_201_CREATED)

    def test_chat_is_blocked_before_order_confirmation(self):
        self.order.status = Order.Status.PLACED
        self.order.save(update_fields=["status", "updated_at"])

        response = self.client.post(
            reverse("orders:chat", args=[self.order.id]),
            {"message": "Please hurry."},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_chat_is_allowed_while_order_is_picked_up(self):
        self.order.status = Order.Status.PICKED_UP
        self.order.save(update_fields=["status", "updated_at"])

        response = self.client.post(
            reverse("orders:chat", args=[self.order.id]),
            {"message": "Please call me at the gate."},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)

    def test_admin_can_discard_order(self):
        admin = User.objects.create_superuser(email="orders-admin@example.com", password="StrongPassword123!")
        self.client.force_authenticate(user=admin)

        response = self.client.post(
            reverse("orders:admin-action", args=[self.order.id]),
            {"action": "cancel"},
            format="json",
        )
        self.order.refresh_from_db()

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(self.order.status, Order.Status.CANCELLED)

    def test_admin_can_delete_order(self):
        admin = User.objects.create_superuser(email="orders-delete-admin@example.com", password="StrongPassword123!")
        self.client.force_authenticate(user=admin)

        response = self.client.post(
            reverse("orders:admin-action", args=[self.order.id]),
            {"action": "delete"},
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_204_NO_CONTENT)
        self.assertFalse(Order.objects.filter(id=self.order.id).exists())
