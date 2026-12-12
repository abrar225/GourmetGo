from decimal import Decimal

from django.contrib.auth import get_user_model
from django.core.management.base import BaseCommand
from django.db import transaction
from django.utils import timezone

from apps.accounts.models import Address
from apps.cart.models import Cart, CartItem
from apps.delivery.models import DeliveryAssignment, DeliveryPartnerProfile, DeliveryTrackingEvent, SupportTicket
from apps.orders.models import Order, OrderItem
from apps.payments.models import Payment, Settlement, SettlementReconEntry
from apps.restaurants.models import (
    Category,
    DeliveryZone,
    MenuItem,
    Restaurant,
    RestaurantOperatingHour,
    RestaurantOwnerProfile,
)


SMOKE_PASSWORD = "GourmeGo123!"


class Command(BaseCommand):
    help = "Seed deterministic smoke-test data for staging and local E2E runs."

    def handle(self, *args, **options):
        with transaction.atomic():
            admin = self._user("admin@gourmego.test", "Smoke", "Admin", "admin", is_staff=True, is_superuser=True)
            customer = self._user("customer@gourmego.test", "Smoke", "Customer", "customer")
            vendor = self._user("vendor@gourmego.test", "Smoke", "Vendor", "restaurant_owner")
            rider = self._user("rider@gourmego.test", "Smoke", "Rider", "delivery_partner")

            # The review screen only exposes approval actions for pending users.
            pending = self._user("pending@gourmego.test", "Pending", "Owner", "restaurant_owner")
            pending.set_unusable_password()
            pending.save(update_fields=["password"])
            RestaurantOwnerProfile.objects.update_or_create(
                user=pending,
                defaults={
                    "business_name": "Pending Kitchen",
                    "verification_status": RestaurantOwnerProfile.VerificationStatus.PENDING,
                    "is_onboarding_complete": True,
                },
            )

            RestaurantOwnerProfile.objects.update_or_create(
                user=vendor,
                defaults={
                    "business_name": "Smoke Kitchen",
                    "legal_name": "Smoke Kitchen Pvt Ltd",
                    "support_email": "vendor@gourmego.test",
                    "support_phone": "+919999999901",
                    "tax_id": "SMOKETAX001",
                    "business_registration_number": "SMOKEBIZ001",
                    "food_safety_license_number": "SMOKEFSSAI001",
                    "government_id_number": "SMOKEGOV001",
                    "bank_account_holder_name": "Smoke Vendor",
                    "bank_account_last4": "4321",
                    "verification_status": RestaurantOwnerProfile.VerificationStatus.APPROVED,
                    "reviewed_by": admin,
                    "reviewed_at": timezone.now(),
                    "is_onboarding_complete": True,
                    "rejection_reason": "",
                },
            )
            DeliveryPartnerProfile.objects.update_or_create(
                user=rider,
                defaults={
                    "vehicle_type": DeliveryPartnerProfile.VehicleType.BIKE,
                    "current_status": DeliveryPartnerProfile.Status.AVAILABLE,
                    "is_available": True,
                    "current_location": "Fort, Mumbai",
                    "latitude": Decimal("18.938800"),
                    "longitude": Decimal("72.835400"),
                    "emergency_contact_name": "Smoke Contact",
                    "emergency_contact_phone": "+919999999902",
                    "government_id_number": "SMOKERIDERGOV001",
                    "driving_license_number": "SMOKEDL001",
                    "vehicle_registration_number": "SMOKEBIKE001",
                    "verification_status": DeliveryPartnerProfile.VerificationStatus.APPROVED,
                    "reviewed_by": admin,
                    "reviewed_at": timezone.now(),
                    "rejection_reason": "",
                },
            )

            restaurant, _ = Restaurant.objects.update_or_create(
                slug="smoke-kitchen",
                defaults={
                    "owner": vendor,
                    "name": "Smoke Kitchen",
                    "cuisine": "Indian",
                    "description": "Deterministic smoke-test restaurant for staging verification.",
                    "address": "1 Smoke Street, Fort, Mumbai",
                    "latitude": Decimal("18.938800"),
                    "longitude": Decimal("72.835400"),
                    "phone_number": "+919999999903",
                    "average_prep_time": 25,
                    "is_active": True,
                },
            )
            DeliveryZone.objects.update_or_create(
                restaurant=restaurant,
                name="Smoke Zone",
                defaults={
                    "postal_codes": "400001,400002",
                    "delivery_fee": Decimal("30.00"),
                    "min_order_value": Decimal("0.00"),
                    "free_delivery_threshold": Decimal("500.00"),
                    "is_active": True,
                },
            )
            for day in range(7):
                RestaurantOperatingHour.objects.update_or_create(
                    restaurant=restaurant,
                    day_of_week=day,
                    defaults={"opens_at": "09:00", "closes_at": "23:00", "is_closed": False},
                )

            category, _ = Category.objects.get_or_create(name="Smoke Specials")
            paneer, _ = MenuItem.objects.update_or_create(
                restaurant=restaurant,
                name="Paneer Smoke Bowl",
                defaults={
                    "category": category,
                    "description": "Paneer, rice, chutney, and grilled vegetables.",
                    "price": Decimal("220.00"),
                    "is_available": True,
                },
            )
            lassi, _ = MenuItem.objects.update_or_create(
                restaurant=restaurant,
                name="Mango Lassi",
                defaults={
                    "category": category,
                    "description": "Cold mango yoghurt drink.",
                    "price": Decimal("90.00"),
                    "is_available": True,
                },
            )

            address, _ = Address.objects.update_or_create(
                user=customer,
                label="Smoke Home",
                defaults={
                    "recipient_name": "Smoke Customer",
                    "phone_number": "+919999999904",
                    "line_1": "42 Smoke Apartment",
                    "line_2": "Fort",
                    "landmark": "Near Smoke Park",
                    "city": "Mumbai",
                    "state": "Maharashtra",
                    "postal_code": "400001",
                    "latitude": Decimal("18.939000"),
                    "longitude": Decimal("72.835900"),
                    "is_default": True,
                },
            )

            cart, _ = Cart.objects.get_or_create(user=customer)
            CartItem.objects.update_or_create(cart=cart, menu_item=paneer, defaults={"quantity": 1})
            CartItem.objects.update_or_create(cart=cart, menu_item=lassi, defaults={"quantity": 2})

            delivered_order = self._order(
                customer,
                restaurant,
                address,
                Order.Status.DELIVERED,
                Decimal("310.00"),
                "SMOKE_SEED_DELIVERED",
            )
            self._order_item(delivered_order, paneer, 1)
            self._order_item(delivered_order, lassi, 1)
            Payment.objects.update_or_create(
                order=delivered_order,
                defaults={
                    "provider": Payment.Provider.MANUAL,
                    "status": Payment.Status.SUCCEEDED,
                    "amount": delivered_order.total,
                    "transaction_reference": "SMOKE-PAY-DELIVERED",
                    "provider_order_id": "smoke_order_delivered",
                    "provider_payment_id": "smoke_payment_delivered",
                },
            )

            active_order = self._order(
                customer,
                restaurant,
                address,
                Order.Status.OUT_FOR_DELIVERY,
                Decimal("250.00"),
                "SMOKE_SEED_ACTIVE",
            )
            self._order_item(active_order, paneer, 1)
            assignment, _ = DeliveryAssignment.objects.update_or_create(
                order=active_order,
                defaults={"partner": rider, "status": DeliveryAssignment.Status.ACCEPTED, "notes": "Smoke delivery"},
            )
            DeliveryTrackingEvent.objects.get_or_create(
                assignment=assignment,
                event_type=DeliveryTrackingEvent.EventType.SYSTEM,
                message="Smoke assignment accepted.",
                defaults={"latitude": Decimal("18.938800"), "longitude": Decimal("72.835400")},
            )

            settlement, _ = Settlement.objects.update_or_create(
                provider_settlement_id="SMOKE-SETTLEMENT-001",
                defaults={
                    "status": "processed",
                    "amount": Decimal("263.50"),
                    "fees": Decimal("46.50"),
                    "tax": Decimal("0.00"),
                    "utr": "SMOKEUTR001",
                    "provider_created_at": timezone.now(),
                    "settled_at": timezone.now(),
                    "raw_payload": {"seed": "smoke"},
                },
            )
            SettlementReconEntry.objects.update_or_create(
                settlement=settlement,
                entity_type="payment",
                entity_id="SMOKE-PAY-DELIVERED",
                defaults={
                    "order": delivered_order,
                    "payment": delivered_order.payment,
                    "amount": delivered_order.total,
                    "credit": Decimal("263.50"),
                    "debit": Decimal("46.50"),
                    "fee": Decimal("46.50"),
                    "tax": Decimal("0.00"),
                    "notes": "Smoke settlement ledger row",
                    "raw_payload": {"seed": "smoke"},
                },
            )
            SupportTicket.objects.update_or_create(
                user=rider,
                subject="Smoke support ticket",
                defaults={
                    "category": SupportTicket.Category.DELIVERY,
                    "description": "Deterministic support ticket for rider smoke navigation.",
                    "status": SupportTicket.Status.OPEN,
                },
            )

        self.stdout.write(self.style.SUCCESS("Smoke data is ready."))
        self.stdout.write(f"Password for all smoke users: {SMOKE_PASSWORD}")
        self.stdout.write("Users: admin@gourmego.test, customer@gourmego.test, vendor@gourmego.test, rider@gourmego.test")

    def _user(self, email, first_name, last_name, role, **flags):
        User = get_user_model()
        user = User.objects.filter(email=email).first()
        defaults = {
            "first_name": first_name,
            "last_name": last_name,
            "role": role,
            "is_active": True,
            "is_email_verified": True,
            "is_staff": flags.get("is_staff", False),
            "is_superuser": flags.get("is_superuser", False),
        }
        if user is None:
            user = User.objects.create_user(email=email, password=SMOKE_PASSWORD, **defaults)
        else:
            for field, value in defaults.items():
                setattr(user, field, value)
            user.set_password(SMOKE_PASSWORD)
            user.save()
        return user

    def _order(self, user, restaurant, address, status, subtotal, marker):
        delivery_fee = Decimal("30.00")
        total = subtotal + delivery_fee
        order = Order.objects.filter(
            user=user,
            restaurant=restaurant,
            delivery_address_text=marker,
        ).first()
        defaults = {
            "delivery_address": address,
            "delivery_address_text": marker,
            "status": status,
            "subtotal": subtotal,
            "discount_amount": Decimal("0.00"),
            "delivery_fee": delivery_fee,
            "total": total,
        }
        if order is None:
            order = Order.objects.create(user=user, restaurant=restaurant, **defaults)
        else:
            for field, value in defaults.items():
                setattr(order, field, value)
            order.save()
        return order

    def _order_item(self, order, menu_item, quantity):
        OrderItem.objects.update_or_create(
            order=order,
            menu_item=menu_item,
            defaults={
                "menu_item_name": menu_item.name,
                "quantity": quantity,
                "unit_price": menu_item.price,
                "total_price": menu_item.price * quantity,
            },
        )
