from decimal import Decimal

from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase

from apps.accounts.models import User
from apps.notifications.models import Notification
from apps.orders.models import Order
from apps.restaurants.models import Restaurant, RestaurantOwnerProfile

from .models import DeliveryAssignment, DeliveryPartnerProfile


class DeliveryFlowTests(APITestCase):
    def setUp(self):
        self.customer = User.objects.create_user(email="delivery-customer@example.com", password="StrongPassword123!")
        self.owner = User.objects.create_user(
            email="delivery-owner@example.com",
            password="StrongPassword123!",
            role=User.Role.RESTAURANT_OWNER,
        )
        RestaurantOwnerProfile.objects.create(
            user=self.owner,
            business_name="Dispatch Ops",
            verification_status=RestaurantOwnerProfile.VerificationStatus.APPROVED,
            is_onboarding_complete=True,
        )
        self.partner = User.objects.create_user(
            email="rider@example.com",
            password="StrongPassword123!",
            role=User.Role.DELIVERY_PARTNER,
        )
        DeliveryPartnerProfile.objects.create(
            user=self.partner,
            verification_status=DeliveryPartnerProfile.VerificationStatus.APPROVED,
            is_available=True,
            current_status=DeliveryPartnerProfile.Status.AVAILABLE,
            latitude=Decimal("18.950000"),
            longitude=Decimal("72.840000"),
        )
        self.restaurant = Restaurant.objects.create(
            owner=self.owner,
            name="Dispatch Kitchen",
            description="Delivery test restaurant",
            address="11 Dispatch Road",
            latitude=Decimal("18.938800"),
            longitude=Decimal("72.835400"),
        )
        self.address = self.customer.addresses.create(
            label="Home",
            recipient_name="Delivery Customer",
            phone_number="+910000000000",
            line_1="11 Dispatch Road",
            city="Mumbai",
            state="MH",
            postal_code="400001",
            latitude=Decimal("18.942000"),
            longitude=Decimal("72.832000"),
            is_default=True,
        )
        self.order = Order.objects.create(
            user=self.customer,
            restaurant=self.restaurant,
            delivery_address=self.address,
            delivery_address_text="Delivery Customer, +910000000000, 11 Dispatch Road, Mumbai, MH, 400001",
            status=Order.Status.CONFIRMED,
            subtotal=Decimal("299.00"),
            total=Decimal("299.00"),
        )

    def test_restaurant_owner_can_assign_delivery_partner(self):
        self.client.force_authenticate(user=self.owner)

        response = self.client.post(
            reverse("delivery:assign-order", args=[self.order.id]),
            {"partner_id": self.partner.id, "notes": "Please deliver quickly."},
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(DeliveryAssignment.objects.count(), 1)
        self.assertEqual(Notification.objects.filter(recipient=self.partner).count(), 1)
        self.assertEqual(Notification.objects.filter(recipient=self.customer).count(), 1)

    def test_delivery_partner_can_pick_up_and_deliver_order(self):
        self.client.force_authenticate(user=self.owner)
        assign_response = self.client.post(
            reverse("delivery:assign-order", args=[self.order.id]),
            {"partner_id": self.partner.id},
            format="json",
        )
        assignment_id = assign_response.data["id"]

        self.client.force_authenticate(user=self.partner)
        pickup_response = self.client.post(
            reverse("delivery:assignment-status", args=[assignment_id]),
            {"status": DeliveryAssignment.Status.PICKED_UP},
            format="json",
        )
        self.order.refresh_from_db()
        deliver_response = self.client.post(
            reverse("delivery:assignment-status", args=[assignment_id]),
            {"status": DeliveryAssignment.Status.DELIVERED},
            format="json",
        )
        self.order.refresh_from_db()

        self.assertEqual(pickup_response.status_code, status.HTTP_200_OK)
        self.assertEqual(deliver_response.status_code, status.HTTP_200_OK)
        self.assertEqual(self.order.status, Order.Status.DELIVERED)

    def test_delivery_pickup_marks_order_as_picked_up(self):
        self.client.force_authenticate(user=self.owner)
        assign_response = self.client.post(
            reverse("delivery:assign-order", args=[self.order.id]),
            {"partner_id": self.partner.id},
            format="json",
        )
        assignment_id = assign_response.data["id"]

        self.client.force_authenticate(user=self.partner)
        pickup_response = self.client.post(
            reverse("delivery:assignment-status", args=[assignment_id]),
            {"status": DeliveryAssignment.Status.PICKED_UP},
            format="json",
        )
        self.order.refresh_from_db()

        self.assertEqual(pickup_response.status_code, status.HTTP_200_OK)
        self.assertEqual(self.order.status, Order.Status.PICKED_UP)

    def test_delivery_partner_can_accept_and_reject_assignment(self):
        self.client.force_authenticate(user=self.owner)
        assign_response = self.client.post(
            reverse("delivery:assign-order", args=[self.order.id]),
            {"partner_id": self.partner.id},
            format="json",
        )
        assignment_id = assign_response.data["id"]

        self.client.force_authenticate(user=self.partner)
        accept_response = self.client.post(
            reverse("delivery:assignment-status", args=[assignment_id]),
            {"status": DeliveryAssignment.Status.ACCEPTED},
            format="json",
        )
        reject_response = self.client.post(
            reverse("delivery:assignment-status", args=[assignment_id]),
            {"status": DeliveryAssignment.Status.CANCELLED},
            format="json",
        )
        self.partner.delivery_profile.refresh_from_db()

        self.assertEqual(accept_response.status_code, status.HTTP_200_OK)
        self.assertEqual(reject_response.status_code, status.HTTP_200_OK)
        self.assertTrue(self.partner.delivery_profile.is_available)
        self.assertEqual(self.partner.delivery_profile.current_status, DeliveryPartnerProfile.Status.AVAILABLE)

    def test_rider_can_send_live_location_ping(self):
        self.client.force_authenticate(user=self.owner)
        assign_response = self.client.post(
            reverse("delivery:assign-order", args=[self.order.id]),
            {"partner_id": self.partner.id},
            format="json",
        )
        assignment_id = assign_response.data["id"]

        self.client.force_authenticate(user=self.partner)
        location_response = self.client.post(
            reverse("delivery:assignment-location", args=[assignment_id]),
            {
                "latitude": "18.943100",
                "longitude": "72.834100",
                "current_location": "Near Marine Drive",
            },
            format="json",
        )
        self.partner.delivery_profile.refresh_from_db()

        self.assertEqual(location_response.status_code, status.HTTP_200_OK)
        self.assertEqual(str(self.partner.delivery_profile.latitude), "18.943100")
        self.assertEqual(str(self.partner.delivery_profile.longitude), "72.834100")
        self.assertEqual(self.partner.delivery_profile.current_location, "Near Marine Drive")
        self.assertGreaterEqual(
            self.order.delivery_assignment.tracking_events.filter(
                event_type="location_ping"
            ).count(),
            1,
        )

    def test_customer_can_view_tracking_with_eta(self):
        self.client.force_authenticate(user=self.owner)
        assign_response = self.client.post(
            reverse("delivery:assign-order", args=[self.order.id]),
            {"partner_id": self.partner.id},
            format="json",
        )
        assignment_id = assign_response.data["id"]

        self.client.force_authenticate(user=self.partner)
        self.client.post(
            reverse("delivery:assignment-status", args=[assignment_id]),
            {"status": DeliveryAssignment.Status.ACCEPTED},
            format="json",
        )
        self.client.post(
            reverse("delivery:assignment-location", args=[assignment_id]),
            {
                "latitude": "18.944100",
                "longitude": "72.833200",
                "current_location": "On the way to pickup",
            },
            format="json",
        )

        self.client.force_authenticate(user=self.customer)
        tracking_response = self.client.get(
            reverse("delivery:assignment-tracking", args=[assignment_id]),
        )

        self.assertEqual(tracking_response.status_code, status.HTTP_200_OK)
        self.assertIn("assignment", tracking_response.data)
        self.assertIn("timeline", tracking_response.data)
        self.assertIsNotNone(tracking_response.data["assignment"]["eta_minutes"])
