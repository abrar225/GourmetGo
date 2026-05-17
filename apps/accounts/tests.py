from django.core.cache import cache
from django.test import override_settings
from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase
from unittest.mock import Mock, patch

from gourme_go.throttles import RegisterThrottle

from apps.delivery.models import DeliveryPartnerProfile
from apps.restaurants.models import Restaurant, RestaurantOwnerProfile

from .models import Address, User


class AccountAPITests(APITestCase):
    def setUp(self):
        cache.clear()

    @override_settings(RESEND_API_KEY="")
    def test_user_can_register(self):
        payload = {
            "email": "newuser@example.com",
            "password": "StrongPassword123!",
            "password_confirm": "StrongPassword123!",
            "first_name": "New",
            "last_name": "User",
        }

        response = self.client.post(reverse("accounts:register-customer"), payload, format="json")

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(User.objects.count(), 1)
        self.assertEqual(User.objects.get().email, payload["email"])
        self.assertEqual(User.objects.get().role, User.Role.CUSTOMER)

    @override_settings(RESEND_API_KEY="re_test_key")
    @patch("apps.accounts.emails.resend.Emails.send")
    def test_registration_sends_verification_email(self, mock_resend_send):
        mock_resend_send.return_value = Mock(id="re_verify_123")

        payload = {
            "email": "verify-me@example.com",
            "password": "StrongPassword123!",
            "password_confirm": "StrongPassword123!",
            "first_name": "Verify",
        }

        response = self.client.post(reverse("accounts:register-customer"), payload, format="json")

        user = User.objects.get(email=payload["email"])
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertFalse(user.is_email_verified)
        self.assertTrue(user.email_verification_token)

        mock_resend_send.assert_called_once()
        call_kwargs = mock_resend_send.call_args[0][0]
        self.assertEqual(call_kwargs["to"], [user.email])
        self.assertIn("Verify your GourmeGo email", call_kwargs["subject"])
        self.assertIn(user.email_verification_token, call_kwargs["text"])

    @override_settings(RESEND_API_KEY="")
    def test_vendor_registration_creates_pending_profile_and_inactive_restaurant(self):
        payload = {
            "email": "vendor@example.com",
            "password": "StrongPassword123!",
            "password_confirm": "StrongPassword123!",
            "first_name": "Vendor",
            "last_name": "Owner",
            "phone_number": "+910000000001",
            "business_name": "Spice Villa Foods",
            "business_registration_number": "REG123",
            "food_safety_license_number": "FSSAI123",
            "government_id_number": "ID9999",
            "business_license_document": "https://example.com/business.pdf",
            "food_safety_document": "https://example.com/fssai.pdf",
            "government_id_document": "https://example.com/id.pdf",
            "bank_account_holder_name": "Vendor Owner",
            "bank_account_last4": "1234",
            "restaurant_name": "Spice Villa",
            "address": "12 Market Street",
        }

        response = self.client.post(reverse("accounts:register-vendor"), payload, format="json")

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        user = User.objects.get(email=payload["email"])
        profile = RestaurantOwnerProfile.objects.get(user=user)
        self.assertEqual(user.role, User.Role.RESTAURANT_OWNER)
        self.assertEqual(profile.verification_status, RestaurantOwnerProfile.VerificationStatus.PENDING)
        self.assertEqual(Restaurant.objects.filter(owner=user, is_active=False).count(), 1)

    @override_settings(RESEND_API_KEY="")
    def test_delivery_registration_creates_pending_profile(self):
        payload = {
            "email": "rider-applicant@example.com",
            "password": "StrongPassword123!",
            "password_confirm": "StrongPassword123!",
            "first_name": "Rider",
            "last_name": "One",
            "phone_number": "+910000000002",
            "vehicle_type": DeliveryPartnerProfile.VehicleType.BIKE,
            "emergency_contact_name": "Emergency One",
            "emergency_contact_phone": "+910000000099",
            "government_id_number": "ID1234",
            "driving_license_number": "DL5678",
            "vehicle_registration_number": "MH01AB1234",
            "government_id_document": "https://example.com/rider-id.pdf",
            "driving_license_document": "https://example.com/rider-dl.pdf",
            "vehicle_registration_document": "https://example.com/rider-rc.pdf",
        }

        response = self.client.post(reverse("accounts:register-delivery"), payload, format="json")

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        user = User.objects.get(email=payload["email"])
        profile = DeliveryPartnerProfile.objects.get(user=user)
        self.assertEqual(user.role, User.Role.DELIVERY_PARTNER)
        self.assertEqual(profile.verification_status, DeliveryPartnerProfile.VerificationStatus.PENDING)
        self.assertFalse(profile.is_available)

    def test_user_can_log_in_with_email_and_fetch_profile(self):
        password = "StrongPassword123!"
        user = User.objects.create_user(
            email="member@example.com",
            password=password,
            first_name="Member",
            last_name="Example",
            is_email_verified=True,
        )

        login_response = self.client.post(
            reverse("accounts:login-customer"),
            {"email": user.email, "password": password},
            format="json",
        )

        self.assertEqual(login_response.status_code, status.HTTP_200_OK)
        self.assertIn("access", login_response.data)

        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {login_response.data['access']}")
        profile_response = self.client.get(reverse("accounts:me"))

        self.assertEqual(profile_response.status_code, status.HTTP_200_OK)
        self.assertEqual(profile_response.data["email"], user.email)

    @override_settings(RESEND_API_KEY="re_test_key")
    @patch("apps.accounts.emails.resend.Emails.send")
    def test_unverified_login_resends_verification_email(self, mock_resend_send):
        mock_resend_send.return_value = Mock(id="re_verify_123")

        password = "StrongPassword123!"
        user = User.objects.create_user(
            email="unverified@example.com",
            password=password,
            is_email_verified=False,
            email_verification_token="verify-token-123",
        )

        response = self.client.post(
            reverse("accounts:login-customer"),
            {"email": user.email, "password": password},
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(
            response.data["error"]["message"],
            "Please verify your email address before logging in.",
        )
        mock_resend_send.assert_called_once()
        call_kwargs = mock_resend_send.call_args[0][0]
        self.assertIn("verify-token-123", call_kwargs["text"])

    @override_settings(DEBUG=True, RESEND_API_KEY="re_test_key")
    @patch("apps.accounts.emails.resend.Emails.send")
    def test_resend_verification_returns_local_debug_link(self, mock_resend_send):
        mock_resend_send.return_value = Mock(id="re_verify_123")

        user = User.objects.create_user(
            email="needs-resend@example.com",
            password="StrongPassword123!",
            is_email_verified=False,
            email_verification_token="old-token",
        )

        response = self.client.post(
            reverse("accounts:resend-verification"),
            {"email": user.email},
            format="json",
        )
        user.refresh_from_db()

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        mock_resend_send.assert_called_once()
        call_kwargs = mock_resend_send.call_args[0][0]
        self.assertIn(user.email_verification_token, response.data["verification_url"])
        self.assertIn(user.email_verification_token, call_kwargs["text"])

    @override_settings(SUPABASE_URL="https://example.supabase.co", SUPABASE_ANON_KEY="anon-key")
    @patch("apps.accounts.views.requests.get")
    def test_supabase_google_login_creates_verified_customer_session(self, mock_get):
        mock_get.return_value.json.return_value = {
            "email": "google-user@example.com",
            "user_metadata": {
                "given_name": "Google",
                "family_name": "User",
            },
        }
        mock_get.return_value.raise_for_status.return_value = None

        response = self.client.post(
            reverse("accounts:supabase-social-login"),
            {"access_token": "supabase-access-token"},
            format="json",
        )

        user = User.objects.get(email="google-user@example.com")
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertIn("access", response.data)
        self.assertEqual(response.data["user"]["role"], User.Role.CUSTOMER)
        self.assertTrue(user.is_email_verified)

    def test_login_fails_on_wrong_role_portal(self):
        password = "StrongPassword123!"
        vendor = User.objects.create_user(
            email="vendor@example.com",
            password=password,
            role=User.Role.RESTAURANT_OWNER,
            is_email_verified=True,
        )

        response = self.client.post(
            reverse("accounts:login-customer"),
            {"email": vendor.email, "password": password},
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_admin_can_log_in_with_admin_portal(self):
        password = "StrongPassword123!"
        admin_user = User.objects.create_superuser(
            email="ops-admin@example.com",
            password=password,
        )

        response = self.client.post(
            reverse("accounts:login-admin"),
            {"email": admin_user.email, "password": password},
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertIn("access", response.data)
        self.assertEqual(response.data["user"]["role"], User.Role.ADMIN)
        self.assertTrue(admin_user.is_email_verified)

    def test_existing_unverified_admin_is_trusted_and_marked_verified_on_login(self):
        password = "StrongPassword123!"
        admin_user = User.objects.create_user(
            email="legacy-admin@example.com",
            password=password,
            role=User.Role.ADMIN,
            is_staff=True,
            is_superuser=True,
            is_email_verified=False,
            email_verification_token="legacy-admin-token",
        )

        response = self.client.post(
            reverse("accounts:login-admin"),
            {"email": admin_user.email, "password": password},
            format="json",
        )

        admin_user.refresh_from_db()
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertIn("access", response.data)
        self.assertTrue(admin_user.is_email_verified)
        self.assertEqual(admin_user.email_verification_token, "")

    def test_profile_can_be_updated(self):
        user = User.objects.create_user(
            email="profile@example.com",
            password="StrongPassword123!",
            first_name="Profile",
        )
        self.client.force_authenticate(user=user)

        response = self.client.patch(
            reverse("accounts:me"),
            {"first_name": "Updated", "phone_number": "+910000000000"},
            format="json",
        )

        user.refresh_from_db()

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(user.first_name, "Updated")
        self.assertEqual(user.phone_number, "+910000000000")

    def test_user_can_manage_saved_addresses(self):
        user = User.objects.create_user(email="address@example.com", password="StrongPassword123!")
        self.client.force_authenticate(user=user)

        create_response = self.client.post(
            reverse("accounts:address-list"),
            {
                "label": "Home",
                "recipient_name": "Address User",
                "phone_number": "+910000000000",
                "line_1": "12 Test Street",
                "city": "Mumbai",
                "state": "MH",
                "postal_code": "400001",
                "is_default": True,
            },
            format="json",
        )
        address_id = create_response.data["id"]
        list_response = self.client.get(reverse("accounts:address-list"))
        update_response = self.client.patch(
            reverse("accounts:address-detail", args=[address_id]),
            {"label": "Work"},
            format="json",
        )

        self.assertEqual(create_response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(list_response.status_code, status.HTTP_200_OK)
        self.assertEqual(len(list_response.data["results"]), 1)
        self.assertEqual(update_response.status_code, status.HTTP_200_OK)
        self.assertEqual(Address.objects.get(pk=address_id).label, "Work")

    def test_api_schema_endpoint_is_available(self):
        response = self.client.get(reverse("api-schema"))

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertIn("GourmeGo API", response.content.decode("utf-8"))

    def test_health_endpoints_are_available(self):
        health_response = self.client.get(reverse("healthz"))
        ready_response = self.client.get(reverse("readyz"))

        self.assertEqual(health_response.status_code, status.HTTP_200_OK)
        self.assertEqual(ready_response.status_code, status.HTTP_200_OK)
        self.assertEqual(health_response.json()["status"], "ok")

    def test_request_id_header_is_echoed_back(self):
        response = self.client.get(reverse("healthz"), HTTP_X_REQUEST_ID="req-test-123")

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response["X-Request-ID"], "req-test-123")

    @override_settings(TOMTOM_API_KEY="tomtom-test-key")
    @patch("apps.accounts.views.requests.get")
    def test_authenticated_user_can_reverse_geocode_location(self, mock_get):
        user = User.objects.create_user(email="geo@example.com", password="StrongPassword123!")
        self.client.force_authenticate(user=user)
        mock_get.return_value.json.return_value = {
            "addresses": [
                {
                    "address": {
                        "streetNameAndNumber": "11 Sea Face Road",
                        "municipality": "Mumbai",
                        "countrySubdivision": "Maharashtra",
                        "postalCode": "400001",
                        "country": "India",
                        "freeformAddress": "11 Sea Face Road, Mumbai, Maharashtra 400001",
                    }
                }
            ]
        }
        mock_get.return_value.raise_for_status.return_value = None

        response = self.client.get(
            reverse("accounts:address-reverse-geocode"),
            {"lat": "18.9388", "lng": "72.8354"},
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["city"], "Mumbai")
        self.assertEqual(response.data["postal_code"], "400001")

    @override_settings(RESEND_API_KEY="")
    def test_register_endpoint_is_rate_limited(self):
        cache.clear()
        original_rate = RegisterThrottle.THROTTLE_RATE
        RegisterThrottle.THROTTLE_RATE = "1/minute"
        payload = {
            "email": "limited@example.com",
            "password": "StrongPassword123!",
            "password_confirm": "StrongPassword123!",
            "first_name": "Rate",
            "last_name": "Limited",
        }
        try:
            first_response = self.client.post(reverse("accounts:register"), payload, format="json")
            second_payload = {**payload, "email": "limited-2@example.com"}
            second_response = self.client.post(reverse("accounts:register"), second_payload, format="json")

            self.assertEqual(first_response.status_code, status.HTTP_201_CREATED)
            self.assertEqual(second_response.status_code, status.HTTP_429_TOO_MANY_REQUESTS)
        finally:
            RegisterThrottle.THROTTLE_RATE = original_rate

    def test_admin_can_approve_vendor_application(self):
        admin_user = User.objects.create_superuser(email="admin@example.com", password="StrongPassword123!")
        vendor_user = User.objects.create_user(
            email="pending-vendor@example.com",
            password="StrongPassword123!",
            role=User.Role.RESTAURANT_OWNER,
        )
        profile = RestaurantOwnerProfile.objects.create(
            user=vendor_user,
            business_name="Pending Foods",
            verification_status=RestaurantOwnerProfile.VerificationStatus.PENDING,
            is_onboarding_complete=True,
        )
        Restaurant.objects.create(
            owner=vendor_user,
            name="Pending Foods",
            address="123 Approvals Lane",
            is_active=False,
        )
        self.client.force_authenticate(user=admin_user)

        response = self.client.post(
            reverse("accounts:admin-user-review", args=[vendor_user.id]),
            {"decision": "approved"},
            format="json",
        )

        profile.refresh_from_db()
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(profile.verification_status, RestaurantOwnerProfile.VerificationStatus.APPROVED)
        self.assertEqual(vendor_user.owned_restaurants.filter(is_active=True).count(), 1)


class AdminUserActionTests(APITestCase):
    def setUp(self):
        self.admin = User.objects.create_superuser(
            email="admin-actions@example.com",
            password="StrongPassword123!",
        )
        self.client.force_authenticate(user=self.admin)
        self.customer = User.objects.create_user(
            email="spam-customer@example.com",
            password="StrongPassword123!",
            first_name="Spam",
            is_email_verified=True,
        )

    def test_admin_can_deactivate_and_reactivate_user(self):
        deactivate_response = self.client.post(
            reverse("accounts:admin-user-action", args=[self.customer.id]),
            {"action": "deactivate"},
            format="json",
        )
        self.customer.refresh_from_db()

        self.assertEqual(deactivate_response.status_code, status.HTTP_200_OK)
        self.assertFalse(self.customer.is_active)

        activate_response = self.client.post(
            reverse("accounts:admin-user-action", args=[self.customer.id]),
            {"action": "activate"},
            format="json",
        )
        self.customer.refresh_from_db()

        self.assertEqual(activate_response.status_code, status.HTTP_200_OK)
        self.assertTrue(self.customer.is_active)

    def test_admin_can_delete_non_admin_user(self):
        response = self.client.post(
            reverse("accounts:admin-user-action", args=[self.customer.id]),
            {"action": "delete"},
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_204_NO_CONTENT)
        self.assertFalse(User.objects.filter(id=self.customer.id).exists())

    def test_admin_cannot_deactivate_self(self):
        response = self.client.post(
            reverse("accounts:admin-user-action", args=[self.admin.id]),
            {"action": "deactivate"},
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
