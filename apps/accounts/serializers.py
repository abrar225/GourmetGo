import logging

from django.contrib.auth import get_user_model
from rest_framework import serializers
from rest_framework.exceptions import ValidationError
from rest_framework_simplejwt.serializers import TokenObtainPairSerializer

from apps.delivery.models import DeliveryPartnerProfile
from apps.restaurants.models import Restaurant, RestaurantOwnerProfile

from .emails import send_verification_email
from .models import Address

User = get_user_model()
logger = logging.getLogger(__name__)


class UserSerializer(serializers.ModelSerializer):
    approval_required = serializers.SerializerMethodField()
    verification_status = serializers.SerializerMethodField()
    verification_message = serializers.SerializerMethodField()
    verification_rejection_reason = serializers.SerializerMethodField()
    can_access_dashboard = serializers.SerializerMethodField()
    verification_documents = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = (
            "id",
            "email",
            "username",
            "first_name",
            "last_name",
            "phone_number",
            "role",
            "approval_required",
            "verification_status",
            "verification_message",
            "verification_rejection_reason",
            "can_access_dashboard",
            "verification_documents",
            "is_active",
            "is_email_verified",
            "date_joined",
        )
        read_only_fields = ("id", "email", "date_joined", "is_email_verified")

    def _verification_context(self, obj):
        if obj.role == User.Role.RESTAURANT_OWNER:
            profile = getattr(obj, "restaurant_owner_profile", None)
            if profile is None:
                return True, RestaurantOwnerProfile.VerificationStatus.PENDING, ""
            return True, profile.verification_status, profile.rejection_reason
        if obj.role == User.Role.DELIVERY_PARTNER:
            profile = getattr(obj, "delivery_profile", None)
            if profile is None:
                return True, DeliveryPartnerProfile.VerificationStatus.PENDING, ""
            return True, profile.verification_status, profile.rejection_reason
        return False, "approved", ""

    def get_approval_required(self, obj):
        required, _, _ = self._verification_context(obj)
        return required

    def get_verification_status(self, obj):
        _, status, _ = self._verification_context(obj)
        return status

    def get_verification_message(self, obj):
        required, status, reason = self._verification_context(obj)
        if not required:
            return "No verification required."
        if status == "approved":
            return "Your registration is approved by admin."
        if status == "rejected":
            if reason:
                return f"Your registration was rejected: {reason}"
            return "Your registration was rejected by admin."
        return "Your registration is under admin review."

    def get_verification_rejection_reason(self, obj):
        _, _, reason = self._verification_context(obj)
        return reason

    def get_can_access_dashboard(self, obj):
        required, status, _ = self._verification_context(obj)
        if not required:
            return True
        return status == "approved"

    def _mask_id(self, value):
        if value and len(value) > 4:
            return value[-4:].rjust(len(value), "*")
        return value

    def get_verification_documents(self, obj):
        if obj.role == User.Role.RESTAURANT_OWNER:
            profile = getattr(obj, "restaurant_owner_profile", None)
            if profile is None:
                return None
            return {
                "business_name": profile.business_name,
                "legal_name": profile.legal_name,
                "support_email": profile.support_email,
                "support_phone": profile.support_phone,
                "tax_id": self._mask_id(profile.tax_id),
                "business_registration_number": self._mask_id(profile.business_registration_number),
                "food_safety_license_number": self._mask_id(profile.food_safety_license_number),
                "government_id_number": self._mask_id(profile.government_id_number),
                "business_license_document": profile.business_license_document,
                "food_safety_document": profile.food_safety_document,
                "government_id_document": profile.government_id_document,
                "bank_account_holder_name": profile.bank_account_holder_name,
                "bank_account_last4": profile.bank_account_last4,
                "reviewed_at": profile.reviewed_at,
            }
        if obj.role == User.Role.DELIVERY_PARTNER:
            profile = getattr(obj, "delivery_profile", None)
            if profile is None:
                return None
            return {
                "vehicle_type": profile.vehicle_type,
                "emergency_contact_name": profile.emergency_contact_name,
                "emergency_contact_phone": profile.emergency_contact_phone,
                "government_id_number": self._mask_id(profile.government_id_number),
                "driving_license_number": self._mask_id(profile.driving_license_number),
                "vehicle_registration_number": self._mask_id(profile.vehicle_registration_number),
                "government_id_document": profile.government_id_document,
                "driving_license_document": profile.driving_license_document,
                "vehicle_registration_document": profile.vehicle_registration_document,
                "reviewed_at": profile.reviewed_at,
            }
        return None


class BaseRegisterSerializer(serializers.ModelSerializer):
    password = serializers.CharField(write_only=True, min_length=8)
    password_confirm = serializers.CharField(write_only=True, min_length=8)

    class Meta:
        model = User
        fields = (
            "email",
            "username",
            "first_name",
            "last_name",
            "phone_number",
            "password",
            "password_confirm",
        )
        extra_kwargs = {
            "username": {"required": False, "allow_blank": True},
            "first_name": {"required": False, "allow_blank": True},
            "last_name": {"required": False, "allow_blank": True},
            "phone_number": {"required": False, "allow_blank": True},
        }

    role = User.Role.CUSTOMER

    def validate(self, attrs):
        if attrs["password"] != attrs.pop("password_confirm"):
            raise serializers.ValidationError({"password_confirm": "Passwords do not match."})
        return attrs

    def create(self, validated_data):
        import secrets
        validated_data["role"] = self.role
        validated_data["email_verification_token"] = secrets.token_urlsafe(48)
        validated_data["is_email_verified"] = False
        user = User.objects.create_user(**validated_data)
        request = self.context.get("request")
        try:
            send_verification_email(user, request=request)
        except Exception:  # noqa: BLE001
            logger.exception("Could not send verification email to %s", user.email)
        return user


class RegisterSerializer(BaseRegisterSerializer):
    pass


class CustomerRegisterSerializer(BaseRegisterSerializer):
    role = User.Role.CUSTOMER


class VendorRegisterSerializer(BaseRegisterSerializer):
    role = User.Role.RESTAURANT_OWNER

    business_name = serializers.CharField(max_length=150, write_only=True)
    legal_name = serializers.CharField(required=False, allow_blank=True, max_length=150, write_only=True)
    support_email = serializers.EmailField(required=False, allow_blank=True, write_only=True)
    support_phone = serializers.CharField(required=False, allow_blank=True, max_length=20, write_only=True)
    tax_id = serializers.CharField(required=False, allow_blank=True, max_length=50, write_only=True)
    business_registration_number = serializers.CharField(max_length=100, write_only=True)
    food_safety_license_number = serializers.CharField(max_length=100, write_only=True)
    government_id_number = serializers.CharField(max_length=100, write_only=True)
    business_license_document = serializers.URLField(write_only=True)
    food_safety_document = serializers.URLField(write_only=True)
    government_id_document = serializers.URLField(write_only=True)
    bank_account_holder_name = serializers.CharField(max_length=150, write_only=True)
    bank_account_last4 = serializers.RegexField(regex=r"^\d{4}$", write_only=True)
    restaurant_name = serializers.CharField(max_length=150, write_only=True)
    cuisine = serializers.CharField(required=False, allow_blank=True, max_length=100, write_only=True)
    description = serializers.CharField(required=False, allow_blank=True, write_only=True)
    address = serializers.CharField(max_length=255, write_only=True)
    restaurant_phone_number = serializers.CharField(
        required=False,
        allow_blank=True,
        max_length=20,
        write_only=True,
    )
    average_prep_time = serializers.IntegerField(required=False, min_value=1, default=30, write_only=True)
    restaurant_latitude = serializers.DecimalField(
        max_digits=9,
        decimal_places=6,
        required=False,
        allow_null=True,
        write_only=True,
    )
    restaurant_longitude = serializers.DecimalField(
        max_digits=9,
        decimal_places=6,
        required=False,
        allow_null=True,
        write_only=True,
    )

    class Meta(BaseRegisterSerializer.Meta):
        fields = BaseRegisterSerializer.Meta.fields + (
            "business_name",
            "legal_name",
            "support_email",
            "support_phone",
            "tax_id",
            "business_registration_number",
            "food_safety_license_number",
            "government_id_number",
            "business_license_document",
            "food_safety_document",
            "government_id_document",
            "bank_account_holder_name",
            "bank_account_last4",
            "restaurant_name",
            "cuisine",
            "description",
            "address",
            "restaurant_phone_number",
            "average_prep_time",
            "restaurant_latitude",
            "restaurant_longitude",
        )

    def create(self, validated_data):
        profile_payload = {
            "business_name": validated_data.pop("business_name"),
            "legal_name": validated_data.pop("legal_name", ""),
            "support_email": validated_data.pop("support_email", ""),
            "support_phone": validated_data.pop("support_phone", ""),
            "tax_id": validated_data.pop("tax_id", ""),
            "business_registration_number": validated_data.pop("business_registration_number"),
            "food_safety_license_number": validated_data.pop("food_safety_license_number"),
            "government_id_number": validated_data.pop("government_id_number"),
            "business_license_document": validated_data.pop("business_license_document"),
            "food_safety_document": validated_data.pop("food_safety_document"),
            "government_id_document": validated_data.pop("government_id_document"),
            "bank_account_holder_name": validated_data.pop("bank_account_holder_name"),
            "bank_account_last4": validated_data.pop("bank_account_last4"),
            "verification_status": RestaurantOwnerProfile.VerificationStatus.PENDING,
            "rejection_reason": "",
            "is_onboarding_complete": True,
        }
        restaurant_payload = {
            "name": validated_data.pop("restaurant_name"),
            "cuisine": validated_data.pop("cuisine", ""),
            "description": validated_data.pop("description", ""),
            "address": validated_data.pop("address"),
            "phone_number": validated_data.pop("restaurant_phone_number", ""),
            "average_prep_time": validated_data.pop("average_prep_time", 30),
            "latitude": validated_data.pop("restaurant_latitude", None),
            "longitude": validated_data.pop("restaurant_longitude", None),
            "is_active": False,
        }
        user = super().create(validated_data)
        RestaurantOwnerProfile.objects.create(user=user, **profile_payload)
        Restaurant.objects.create(owner=user, **restaurant_payload)
        return user


class DeliveryPartnerRegisterSerializer(BaseRegisterSerializer):
    role = User.Role.DELIVERY_PARTNER

    vehicle_type = serializers.ChoiceField(
        choices=DeliveryPartnerProfile.VehicleType.choices,
        write_only=True,
    )
    emergency_contact_name = serializers.CharField(max_length=150, write_only=True)
    emergency_contact_phone = serializers.CharField(max_length=20, write_only=True)
    government_id_number = serializers.CharField(max_length=100, write_only=True)
    driving_license_number = serializers.CharField(max_length=100, write_only=True)
    vehicle_registration_number = serializers.CharField(max_length=100, write_only=True)
    government_id_document = serializers.URLField(write_only=True)
    driving_license_document = serializers.URLField(write_only=True)
    vehicle_registration_document = serializers.URLField(write_only=True)
    latitude = serializers.DecimalField(
        max_digits=9,
        decimal_places=6,
        required=False,
        allow_null=True,
        write_only=True,
    )
    longitude = serializers.DecimalField(
        max_digits=9,
        decimal_places=6,
        required=False,
        allow_null=True,
        write_only=True,
    )
    current_location = serializers.CharField(required=False, allow_blank=True, max_length=255, write_only=True)

    class Meta(BaseRegisterSerializer.Meta):
        fields = BaseRegisterSerializer.Meta.fields + (
            "vehicle_type",
            "emergency_contact_name",
            "emergency_contact_phone",
            "government_id_number",
            "driving_license_number",
            "vehicle_registration_number",
            "government_id_document",
            "driving_license_document",
            "vehicle_registration_document",
            "latitude",
            "longitude",
            "current_location",
        )

    def create(self, validated_data):
        profile_payload = {
            "vehicle_type": validated_data.pop("vehicle_type"),
            "emergency_contact_name": validated_data.pop("emergency_contact_name"),
            "emergency_contact_phone": validated_data.pop("emergency_contact_phone"),
            "government_id_number": validated_data.pop("government_id_number"),
            "driving_license_number": validated_data.pop("driving_license_number"),
            "vehicle_registration_number": validated_data.pop("vehicle_registration_number"),
            "government_id_document": validated_data.pop("government_id_document"),
            "driving_license_document": validated_data.pop("driving_license_document"),
            "vehicle_registration_document": validated_data.pop("vehicle_registration_document"),
            "latitude": validated_data.pop("latitude", None),
            "longitude": validated_data.pop("longitude", None),
            "current_location": validated_data.pop("current_location", ""),
            "verification_status": DeliveryPartnerProfile.VerificationStatus.PENDING,
            "rejection_reason": "",
            "is_available": False,
            "current_status": DeliveryPartnerProfile.Status.OFFLINE,
        }
        user = super().create(validated_data)
        DeliveryPartnerProfile.objects.create(user=user, **profile_payload)
        return user


class EmailTokenObtainPairSerializer(TokenObtainPairSerializer):
    username_field = User.USERNAME_FIELD

    def _is_trusted_admin(self):
        return self.user.role == User.Role.ADMIN or self.user.is_staff or self.user.is_superuser

    def validate(self, attrs):
        data = super().validate(attrs)
        if not self.user.is_email_verified:
            if self._is_trusted_admin():
                self.user.is_email_verified = True
                self.user.email_verification_token = ""
                self.user.save(update_fields=["is_email_verified", "email_verification_token"])
            else:
                request = self.context.get("request")
                try:
                    send_verification_email(self.user, request=request)
                except Exception:  # noqa: BLE001
                    logger.exception("Could not resend verification email to %s during login", self.user.email)
                raise ValidationError({"detail": "Please verify your email address before logging in."})
        data["user"] = UserSerializer(self.user).data
        return data


class RoleRestrictedTokenObtainPairSerializer(EmailTokenObtainPairSerializer):
    expected_role = None

    def validate(self, attrs):
        data = super().validate(attrs)
        if self.expected_role and self.user.role != self.expected_role:
            raise ValidationError({"detail": "Use the correct portal for your account type."})
        return data


class CustomerLoginSerializer(RoleRestrictedTokenObtainPairSerializer):
    expected_role = User.Role.CUSTOMER


class VendorLoginSerializer(RoleRestrictedTokenObtainPairSerializer):
    expected_role = User.Role.RESTAURANT_OWNER


class DeliveryLoginSerializer(RoleRestrictedTokenObtainPairSerializer):
    expected_role = User.Role.DELIVERY_PARTNER


class AdminLoginSerializer(RoleRestrictedTokenObtainPairSerializer):
    expected_role = User.Role.ADMIN


class ApprovalDecisionSerializer(serializers.Serializer):
    decision = serializers.ChoiceField(choices=("approved", "rejected"))
    rejection_reason = serializers.CharField(required=False, allow_blank=True)

    def validate(self, attrs):
        if attrs["decision"] == "rejected" and not attrs.get("rejection_reason", "").strip():
            raise serializers.ValidationError(
                {"rejection_reason": "Please provide a rejection reason for audit trail."}
            )
        return attrs


class AddressSerializer(serializers.ModelSerializer):
    full_address = serializers.SerializerMethodField()

    class Meta:
        model = Address
        fields = (
            "id",
            "label",
            "recipient_name",
            "phone_number",
            "line_1",
            "line_2",
            "landmark",
            "city",
            "state",
            "postal_code",
            "latitude",
            "longitude",
            "full_address",
            "is_default",
        )
        read_only_fields = ("id", "full_address")

    def get_full_address(self, obj):
        parts = [
            obj.line_1,
            obj.line_2,
            obj.landmark,
            obj.city,
            obj.state,
            obj.postal_code,
        ]
        return ", ".join(part for part in parts if part)
