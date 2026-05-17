import requests
from django.conf import settings
from django.db.models import ProtectedError
from django.shortcuts import get_object_or_404, redirect
from django.utils import timezone
from rest_framework import generics, permissions, status
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.tokens import RefreshToken
from rest_framework_simplejwt.views import TokenObtainPairView

from gourme_go.throttles import LoginThrottle, RegisterThrottle

from apps.delivery.models import DeliveryPartnerProfile
from apps.restaurants.models import RestaurantOwnerProfile

from .models import Address, User
from .emails import build_frontend_login_url, build_verification_url, send_verification_email
from .serializers import (
    AdminLoginSerializer,
    AddressSerializer,
    ApprovalDecisionSerializer,
    CustomerLoginSerializer,
    CustomerRegisterSerializer,
    DeliveryLoginSerializer,
    DeliveryPartnerRegisterSerializer,
    EmailTokenObtainPairSerializer,
    RegisterSerializer,
    UserSerializer,
    VendorLoginSerializer,
    VendorRegisterSerializer,
)

import logging
logger = logging.getLogger(__name__)


def _login_path_for_user(user):
    if user.role == User.Role.RESTAURANT_OWNER:
        return "/login/vendor"
    if user.role == User.Role.DELIVERY_PARTNER:
        return "/login/delivery"
    if user.role == User.Role.ADMIN:
        return "/login/admin"
    return "/login"


class RegisterView(generics.CreateAPIView):
    queryset = User.objects.all()
    serializer_class = RegisterSerializer
    permission_classes = [permissions.AllowAny]
    throttle_classes = [RegisterThrottle]


class CustomerRegisterView(generics.CreateAPIView):
    queryset = User.objects.all()
    serializer_class = CustomerRegisterSerializer
    permission_classes = [permissions.AllowAny]
    throttle_classes = [RegisterThrottle]


class VendorRegisterView(generics.CreateAPIView):
    queryset = User.objects.all()
    serializer_class = VendorRegisterSerializer
    permission_classes = [permissions.AllowAny]
    throttle_classes = [RegisterThrottle]


class DeliveryRegisterView(generics.CreateAPIView):
    queryset = User.objects.all()
    serializer_class = DeliveryPartnerRegisterSerializer
    permission_classes = [permissions.AllowAny]
    throttle_classes = [RegisterThrottle]


class LoginView(TokenObtainPairView):
    serializer_class = EmailTokenObtainPairSerializer
    permission_classes = [permissions.AllowAny]
    throttle_classes = [LoginThrottle]


class CustomerLoginView(TokenObtainPairView):
    serializer_class = CustomerLoginSerializer
    permission_classes = [permissions.AllowAny]
    throttle_classes = [LoginThrottle]


class VendorLoginView(TokenObtainPairView):
    serializer_class = VendorLoginSerializer
    permission_classes = [permissions.AllowAny]
    throttle_classes = [LoginThrottle]


class DeliveryLoginView(TokenObtainPairView):
    serializer_class = DeliveryLoginSerializer
    permission_classes = [permissions.AllowAny]
    throttle_classes = [LoginThrottle]


class AdminLoginView(TokenObtainPairView):
    serializer_class = AdminLoginSerializer
    permission_classes = [permissions.AllowAny]
    throttle_classes = [LoginThrottle]


class ProfileView(generics.RetrieveUpdateAPIView):
    serializer_class = UserSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_object(self):
        return self.request.user


class AddressListCreateView(generics.ListCreateAPIView):
    serializer_class = AddressSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        return Address.objects.filter(user=self.request.user)

    def perform_create(self, serializer):
        serializer.save(user=self.request.user)


class AddressDetailView(generics.RetrieveUpdateDestroyAPIView):
    serializer_class = AddressSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        return Address.objects.filter(user=self.request.user)


class AddressReverseGeocodeView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        raw_lat = request.query_params.get("lat", "").strip()
        raw_lng = request.query_params.get("lng", "").strip()
        if not raw_lat or not raw_lng:
            return Response({"detail": "lat and lng are required."}, status=status.HTTP_400_BAD_REQUEST)
        try:
            lat = float(raw_lat)
            lng = float(raw_lng)
            if not (-90 <= lat <= 90) or not (-180 <= lng <= 180):
                raise ValueError
        except (ValueError, TypeError):
            return Response({"detail": "lat must be -90 to 90, lng must be -180 to 180."}, status=status.HTTP_400_BAD_REQUEST)
        if not settings.TOMTOM_API_KEY:
            return Response(
                {"detail": "TomTom API key is not configured."},
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )

        try:
            response = requests.get(
                "https://api.tomtom.com/search/2/reverseGeocode/"
                f"{lat},{lng}.json",
                headers={"X-TomTom-API-Key": settings.TOMTOM_API_KEY},
                timeout=10,
            )
            response.raise_for_status()
            payload = response.json()
            addresses = payload.get("addresses", [])
            if not addresses:
                return Response(
                    {"detail": "Could not resolve address for this location."},
                    status=status.HTTP_404_NOT_FOUND,
                )

            address_data = addresses[0].get("address", {})
            structured = {
                "line_1": address_data.get("streetNameAndNumber")
                or address_data.get("streetName")
                or address_data.get("freeformAddress", ""),
                "city": address_data.get("municipality")
                or address_data.get("localName")
                or "",
                "state": address_data.get("countrySubdivision")
                or "",
                "postal_code": address_data.get("postalCode") or "",
                "country": address_data.get("country") or "",
                "formatted_address": address_data.get("freeformAddress") or "",
                "latitude": lat,
                "longitude": lng,
            }
            return Response(structured, status=status.HTTP_200_OK)
        except requests.RequestException:
            return Response(
                {"detail": "Could not fetch location details from geocoding provider."},
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )


class ResendVerificationView(APIView):
    permission_classes = [permissions.AllowAny]
    throttle_classes = [RegisterThrottle]

    def post(self, request):
        email = request.data.get("email", "").strip().lower()
        if not email:
            return Response({"detail": "Email is required."}, status=status.HTTP_400_BAD_REQUEST)
        payload = {"detail": "If the email exists and is not verified, a verification link has been sent."}
        try:
            user = User.objects.get(email=email, is_email_verified=False)
            import secrets
            user.email_verification_token = secrets.token_urlsafe(48)
            user.save(update_fields=["email_verification_token"])
            try:
                send_verification_email(user, request=request)
            except Exception:  # noqa: BLE001
                logger.exception("Could not send verification email to %s", user.email)
                payload["detail"] = "We could not send the verification email right now. Please try again in a moment."
            if settings.DEBUG:
                payload["verification_url"] = build_verification_url(user, request=request)
        except User.DoesNotExist:
            pass
        return Response(payload, status=status.HTTP_200_OK)


class SupabaseSocialLoginView(APIView):
    permission_classes = [permissions.AllowAny]
    throttle_classes = [LoginThrottle]

    def post(self, request):
        access_token = request.data.get("access_token", "").strip()
        if not access_token:
            return Response({"detail": "Supabase access token is required."}, status=status.HTTP_400_BAD_REQUEST)
        if not settings.SUPABASE_URL or not settings.SUPABASE_ANON_KEY:
            return Response({"detail": "Google login is not configured."}, status=status.HTTP_503_SERVICE_UNAVAILABLE)

        try:
            supabase_response = requests.get(
                f"{settings.SUPABASE_URL.rstrip('/')}/auth/v1/user",
                headers={
                    "apikey": settings.SUPABASE_ANON_KEY,
                    "Authorization": f"Bearer {access_token}",
                },
                timeout=10,
            )
            supabase_response.raise_for_status()
        except requests.RequestException:
            return Response({"detail": "Could not verify Google login."}, status=status.HTTP_401_UNAUTHORIZED)

        payload = supabase_response.json()
        email = (payload.get("email") or "").strip().lower()
        if not email:
            return Response({"detail": "Google account did not provide an email address."}, status=status.HTTP_400_BAD_REQUEST)

        metadata = payload.get("user_metadata") or {}
        full_name = (metadata.get("full_name") or metadata.get("name") or "").strip()
        first_name = metadata.get("given_name") or (full_name.split(" ", 1)[0] if full_name else "")
        last_name = metadata.get("family_name") or (full_name.split(" ", 1)[1] if " " in full_name else "")
        user, created = User.objects.get_or_create(
            email=email,
            defaults={
                "username": User.objects._build_unique_username(email.split("@")[0]),
                "first_name": first_name,
                "last_name": last_name,
                "role": User.Role.CUSTOMER,
                "is_email_verified": True,
            },
        )
        update_fields = []
        if not user.is_email_verified:
            user.is_email_verified = True
            user.email_verification_token = ""
            update_fields.extend(["is_email_verified", "email_verification_token"])
        if created:
            user.set_unusable_password()
            user.save(update_fields=["password"])
        elif update_fields:
            user.save(update_fields=update_fields)

        refresh = RefreshToken.for_user(user)
        return Response(
            {
                "access": str(refresh.access_token),
                "refresh": str(refresh),
                "user": UserSerializer(user).data,
            },
            status=status.HTTP_200_OK,
        )


class AdminUserListView(generics.ListAPIView):
    queryset = User.objects.all().order_by("-date_joined")
    serializer_class = UserSerializer
    permission_classes = [permissions.IsAdminUser]


class AdminUserDetailView(generics.RetrieveUpdateDestroyAPIView):
    queryset = User.objects.all()
    serializer_class = UserSerializer
    permission_classes = [permissions.IsAdminUser]

    def partial_update(self, request, *args, **kwargs):
        target_user = self.get_object()
        requested_active = request.data.get("is_active", None)
        is_deactivation = requested_active in {False, "false", "False", "0", 0}
        if target_user.pk == request.user.pk and is_deactivation:
            return Response(
                {"detail": "You cannot deactivate your own admin account."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        return super().partial_update(request, *args, **kwargs)

    def destroy(self, request, *args, **kwargs):
        target_user = self.get_object()
        if target_user.pk == request.user.pk:
            return Response(
                {"detail": "You cannot delete your own admin account."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if target_user.is_superuser:
            return Response(
                {"detail": "Superuser accounts cannot be permanently deleted from this panel."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        try:
            target_user.delete()
        except ProtectedError:
            _set_admin_managed_user_active_state(target_user, is_active=False)
            payload = UserSerializer(target_user).data
            payload["detail"] = "This user has protected records, so the account was blocked instead of permanently deleted."
            return Response(payload, status=status.HTTP_200_OK)
        return Response(status=status.HTTP_204_NO_CONTENT)


class AdminUserReviewView(APIView):
    permission_classes = [permissions.IsAdminUser]

    def post(self, request, pk):
        target_user = get_object_or_404(User, pk=pk)
        serializer = ApprovalDecisionSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        decision = serializer.validated_data["decision"]
        rejection_reason = serializer.validated_data.get("rejection_reason", "").strip()

        if target_user.role == User.Role.RESTAURANT_OWNER:
            profile = get_object_or_404(RestaurantOwnerProfile, user=target_user)
            profile.verification_status = (
                RestaurantOwnerProfile.VerificationStatus.APPROVED
                if decision == "approved"
                else RestaurantOwnerProfile.VerificationStatus.REJECTED
            )
            profile.rejection_reason = rejection_reason if decision == "rejected" else ""
            profile.reviewed_by = request.user
            profile.reviewed_at = timezone.now()
            profile.save(
                update_fields=[
                    "verification_status",
                    "rejection_reason",
                    "reviewed_by",
                    "reviewed_at",
                    "updated_at",
                ]
            )
            target_user.owned_restaurants.update(is_active=(decision == "approved"))
        elif target_user.role == User.Role.DELIVERY_PARTNER:
            profile = get_object_or_404(DeliveryPartnerProfile, user=target_user)
            profile.verification_status = (
                DeliveryPartnerProfile.VerificationStatus.APPROVED
                if decision == "approved"
                else DeliveryPartnerProfile.VerificationStatus.REJECTED
            )
            profile.rejection_reason = rejection_reason if decision == "rejected" else ""
            profile.reviewed_by = request.user
            profile.reviewed_at = timezone.now()
            profile.current_status = (
                DeliveryPartnerProfile.Status.AVAILABLE
                if decision == "approved"
                else DeliveryPartnerProfile.Status.OFFLINE
            )
            profile.is_available = decision == "approved"
            profile.save(
                update_fields=[
                    "verification_status",
                    "rejection_reason",
                    "reviewed_by",
                    "reviewed_at",
                    "current_status",
                    "is_available",
                    "last_active_at",
                ]
            )
        else:
            return Response(
                {"detail": "Only restaurant-owner and delivery-partner accounts require approval."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        return Response(UserSerializer(target_user).data, status=status.HTTP_200_OK)


def _set_admin_managed_user_active_state(user, *, is_active):
    user.is_active = is_active
    user.save(update_fields=["is_active"])

    if user.role == User.Role.RESTAURANT_OWNER:
        profile = getattr(user, "restaurant_owner_profile", None)
        can_reactivate_restaurants = (
            is_active
            and profile is not None
            and profile.verification_status == RestaurantOwnerProfile.VerificationStatus.APPROVED
        )
        user.owned_restaurants.update(is_active=can_reactivate_restaurants)
    elif user.role == User.Role.DELIVERY_PARTNER:
        profile = getattr(user, "delivery_profile", None)
        if profile is not None:
            is_available = is_active and (
                profile.verification_status == DeliveryPartnerProfile.VerificationStatus.APPROVED
            )
            profile.is_available = is_available
            profile.current_status = (
                DeliveryPartnerProfile.Status.AVAILABLE
                if is_available
                else DeliveryPartnerProfile.Status.OFFLINE
            )
            profile.save(update_fields=["is_available", "current_status", "last_active_at"])


class AdminUserActionView(APIView):
    permission_classes = [permissions.IsAdminUser]

    allowed_actions = {"activate", "deactivate", "delete"}

    def post(self, request, pk):
        target_user = get_object_or_404(User, pk=pk)
        action = str(request.data.get("action", "")).strip().lower()

        if action not in self.allowed_actions:
            return Response(
                {"detail": "Choose a valid user action."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if action in {"deactivate", "delete"} and target_user.pk == request.user.pk:
            return Response(
                {"detail": "You cannot deactivate or delete your own admin account."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if action == "delete":
            if target_user.is_superuser:
                return Response(
                    {"detail": "Superuser accounts cannot be permanently deleted from this panel."},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            try:
                target_user.delete()
            except ProtectedError:
                _set_admin_managed_user_active_state(target_user, is_active=False)
                payload = UserSerializer(target_user).data
                payload["detail"] = "This user has protected records, so the account was blocked instead of permanently deleted."
                return Response(payload, status=status.HTTP_200_OK)
            return Response(status=status.HTTP_204_NO_CONTENT)

        _set_admin_managed_user_active_state(target_user, is_active=(action == "activate"))

        return Response(UserSerializer(target_user).data, status=status.HTTP_200_OK)


class VerifyEmailView(APIView):
    permission_classes = [permissions.AllowAny]
    throttle_classes = [RegisterThrottle]

    def get(self, request, token):
        user = get_object_or_404(User, email_verification_token=token)
        if user.is_email_verified:
            login_url = build_frontend_login_url(path=_login_path_for_user(user), email_verified="already", email=user.email)
            if login_url:
                return redirect(login_url)
            return Response({"detail": "Email is already verified."}, status=status.HTTP_200_OK)
        user.is_email_verified = True
        user.email_verification_token = ""
        user.save(update_fields=["is_email_verified", "email_verification_token"])
        login_url = build_frontend_login_url(path=_login_path_for_user(user), email_verified="success", email=user.email)
        if login_url:
            return redirect(login_url)
        return Response({"detail": "Email verified successfully."}, status=status.HTTP_200_OK)
