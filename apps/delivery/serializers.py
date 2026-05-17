from rest_framework import serializers

from .eta import compute_assignment_tracking_metrics
from .models import (
    DeliveryAssignment,
    DeliveryPartnerProfile,
    DeliveryReview,
    DeliveryTrackingEvent,
    SupportTicket,
)


class DeliveryPartnerProfileSerializer(serializers.ModelSerializer):
    user_id = serializers.IntegerField(source="user.id", read_only=True)
    email = serializers.CharField(source="user.email", read_only=True)
    full_name = serializers.SerializerMethodField()
    verification_status_label = serializers.CharField(source="get_verification_status_display", read_only=True)
    reviewed_by_email = serializers.CharField(source="reviewed_by.email", read_only=True)
    distance_km = serializers.SerializerMethodField()

    class Meta:
        model = DeliveryPartnerProfile
        fields = (
            "id",
            "user_id",
            "email",
            "full_name",
            "vehicle_type",
            "current_status",
            "is_available",
            "current_location",
            "latitude",
            "longitude",
            "distance_km",
            "emergency_contact_name",
            "emergency_contact_phone",
            "government_id_number",
            "driving_license_number",
            "vehicle_registration_number",
            "government_id_document",
            "driving_license_document",
            "vehicle_registration_document",
            "verification_status",
            "verification_status_label",
            "reviewed_by_email",
            "reviewed_at",
            "rejection_reason",
            "last_active_at",
        )
        read_only_fields = (
            "id",
            "user_id",
            "email",
            "full_name",
            "verification_status",
            "verification_status_label",
            "reviewed_by_email",
            "reviewed_at",
            "rejection_reason",
            "last_active_at",
            "distance_km",
        )

    def get_full_name(self, obj):
        return obj.user.get_full_name() or obj.user.username or obj.user.email

    def get_distance_km(self, obj):
        value = getattr(obj, "distance_km", None)
        if value is None:
            return None
        return round(float(value), 2)


class DeliveryAssignmentSerializer(serializers.ModelSerializer):
    order_id = serializers.IntegerField(source="order.id", read_only=True)
    restaurant_name = serializers.CharField(source="order.restaurant.name", read_only=True)
    customer_name = serializers.SerializerMethodField()
    delivery_address_text = serializers.CharField(source="order.delivery_address_text", read_only=True)
    order_total = serializers.DecimalField(source="order.total", max_digits=10, decimal_places=2, read_only=True)
    earning_amount = serializers.SerializerMethodField()
    eta_minutes = serializers.SerializerMethodField()
    distance_to_customer_km = serializers.SerializerMethodField()
    distance_to_restaurant_km = serializers.SerializerMethodField()
    rider_latitude = serializers.SerializerMethodField()
    rider_longitude = serializers.SerializerMethodField()
    rider_current_location = serializers.SerializerMethodField()
    restaurant_latitude = serializers.DecimalField(
        source="order.restaurant.latitude",
        max_digits=9,
        decimal_places=6,
        allow_null=True,
        read_only=True,
    )
    restaurant_longitude = serializers.DecimalField(
        source="order.restaurant.longitude",
        max_digits=9,
        decimal_places=6,
        allow_null=True,
        read_only=True,
    )
    customer_latitude = serializers.DecimalField(
        source="order.delivery_address.latitude",
        max_digits=9,
        decimal_places=6,
        allow_null=True,
        read_only=True,
    )
    customer_longitude = serializers.DecimalField(
        source="order.delivery_address.longitude",
        max_digits=9,
        decimal_places=6,
        allow_null=True,
        read_only=True,
    )

    class Meta:
        model = DeliveryAssignment
        fields = (
            "id",
            "order_id",
            "restaurant_name",
            "customer_name",
            "delivery_address_text",
            "order_total",
            "earning_amount",
            "eta_minutes",
            "distance_to_customer_km",
            "distance_to_restaurant_km",
            "rider_latitude",
            "rider_longitude",
            "rider_current_location",
            "restaurant_latitude",
            "restaurant_longitude",
            "customer_latitude",
            "customer_longitude",
            "status",
            "notes",
            "assigned_at",
            "picked_up_at",
            "delivered_at",
        )

    def get_customer_name(self, obj):
        return obj.order.user.get_full_name() or obj.order.user.username or obj.order.user.email

    def get_earning_amount(self, obj):
        # Keep payout logic explicit and deterministic until full settlement engine is wired.
        return f"{max(float(obj.order.delivery_fee), 20.0):.2f}"

    def _metrics(self, obj):
        cached = getattr(obj, "_tracking_metrics", None)
        if cached is None:
            cached = compute_assignment_tracking_metrics(obj)
            setattr(obj, "_tracking_metrics", cached)
        return cached

    def get_eta_minutes(self, obj):
        return self._metrics(obj).get("eta_minutes")

    def get_distance_to_customer_km(self, obj):
        return self._metrics(obj).get("distance_to_customer_km")

    def get_distance_to_restaurant_km(self, obj):
        return self._metrics(obj).get("distance_to_restaurant_km")

    def get_rider_latitude(self, obj):
        return self._metrics(obj).get("rider_latitude")

    def get_rider_longitude(self, obj):
        return self._metrics(obj).get("rider_longitude")

    def get_rider_current_location(self, obj):
        return self._metrics(obj).get("rider_current_location")


class DeliveryAssignmentWriteSerializer(serializers.Serializer):
    partner_id = serializers.IntegerField()
    notes = serializers.CharField(required=False, allow_blank=True, max_length=255)

    def validate_partner_id(self, value):
        from django.contrib.auth import get_user_model

        User = get_user_model()
        partner = User.objects.filter(pk=value, role=User.Role.DELIVERY_PARTNER).first()
        if not partner:
            raise serializers.ValidationError("Selected user is not a delivery partner.")
        profile = getattr(partner, "delivery_profile", None)
        if profile is None or profile.verification_status != DeliveryPartnerProfile.VerificationStatus.APPROVED:
            raise serializers.ValidationError("Selected delivery partner is not approved by admin yet.")
        return partner

    def to_internal_value(self, data):
        validated = super().to_internal_value(data)
        validated["partner"] = validated.pop("partner_id")
        return validated


class DeliveryAssignmentStatusUpdateSerializer(serializers.Serializer):
    status = serializers.ChoiceField(choices=DeliveryAssignment.Status.choices)


class DeliveryLocationUpdateSerializer(serializers.Serializer):
    latitude = serializers.DecimalField(max_digits=9, decimal_places=6)
    longitude = serializers.DecimalField(max_digits=9, decimal_places=6)
    current_location = serializers.CharField(required=False, allow_blank=True, max_length=255)


class DeliveryTrackingEventSerializer(serializers.ModelSerializer):
    event_type_label = serializers.CharField(source="get_event_type_display", read_only=True)

    class Meta:
        model = DeliveryTrackingEvent
        fields = (
            "id",
            "event_type",
            "event_type_label",
            "message",
            "latitude",
            "longitude",
            "location_text",
        )


class DeliveryReviewSerializer(serializers.ModelSerializer):
    customer_name = serializers.CharField(source="customer.get_full_name", read_only=True)

    class Meta:
        model = DeliveryReview
        fields = (
            "id",
            "assignment",
            "customer",
            "customer_name",
            "rating",
            "comment",
            "created_at",
        )
        read_only_fields = ("id", "customer", "created_at")


class SupportTicketSerializer(serializers.ModelSerializer):
    category_label = serializers.CharField(source="get_category_display", read_only=True)
    status_label = serializers.CharField(source="get_status_display", read_only=True)

    class Meta:
        model = SupportTicket
        fields = (
            "id",
            "category",
            "category_label",
            "subject",
            "description",
            "status",
            "status_label",
            "created_at",
            "updated_at",
        )
        read_only_fields = ("id", "status", "status_label", "created_at", "updated_at")
