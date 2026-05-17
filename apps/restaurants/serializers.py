from django.db.models import Avg, Count
from rest_framework import serializers

from .images import absolute_file_url, compressed_image_upload
from .models import (
    Category,
    CuisineTag,
    DeliveryZone,
    MenuItem,
    Restaurant,
    RestaurantOperatingHour,
    RestaurantOwnerProfile,
)


class CuisineTagSerializer(serializers.ModelSerializer):
    class Meta:
        model = CuisineTag
        fields = ("id", "name", "slug")
        read_only_fields = ("id", "slug")


class RestaurantOperatingHourSerializer(serializers.ModelSerializer):
    day_name = serializers.CharField(source="get_day_of_week_display", read_only=True)

    class Meta:
        model = RestaurantOperatingHour
        fields = ("id", "day_of_week", "day_name", "opens_at", "closes_at", "is_closed")
        read_only_fields = ("id", "day_name")


class DeliveryZoneSerializer(serializers.ModelSerializer):
    postal_code_list = serializers.SerializerMethodField()

    class Meta:
        model = DeliveryZone
        fields = (
            "id",
            "name",
            "postal_codes",
            "postal_code_list",
            "delivery_fee",
            "min_order_value",
            "free_delivery_threshold",
            "is_active",
        )
        read_only_fields = ("id", "postal_code_list")

    def get_postal_code_list(self, obj):
        return sorted(obj.normalized_postal_codes())


class RestaurantListSerializer(serializers.ModelSerializer):
    average_rating = serializers.SerializerMethodField()
    review_count = serializers.SerializerMethodField()
    cuisine_tags = CuisineTagSerializer(many=True, read_only=True)
    is_open_now = serializers.SerializerMethodField()
    distance_km = serializers.SerializerMethodField()
    is_veg = serializers.SerializerMethodField()
    is_non_veg = serializers.SerializerMethodField()
    logo_image_url = serializers.SerializerMethodField()
    cover_image_url = serializers.SerializerMethodField()

    class Meta:
        model = Restaurant
        fields = (
            "id",
            "name",
            "slug",
            "cuisine",
            "cuisine_tags",
            "description",
            "address",
            "latitude",
            "longitude",
            "is_open_now",
            "distance_km",
            "average_rating",
            "review_count",
            "is_pure_veg",
            "is_veg",
            "is_non_veg",
            "logo_image_url",
            "cover_image_url",
        )

    def get_logo_image_url(self, obj):
        return absolute_file_url(self.context.get("request"), obj.logo_image)

    def get_cover_image_url(self, obj):
        return absolute_file_url(self.context.get("request"), obj.cover_image)

    def get_is_veg(self, obj):
        # A restaurant is "veg friendly" if it's pure veg or has at least one veg item
        if obj.is_pure_veg:
            return True
        return obj.menu_items.filter(is_veg=True, is_available=True).exists()

    def get_is_non_veg(self, obj):
        # A restaurant has non-veg if it's NOT pure veg and has at least one non-veg item
        if obj.is_pure_veg:
            return False
        return obj.menu_items.filter(is_veg=False, is_available=True).exists()

    def get_average_rating(self, obj):
        return round(obj.reviews.aggregate(avg=Avg("rating"))["avg"] or 0, 1)

    def get_review_count(self, obj):
        return obj.reviews.aggregate(count=Count("id"))["count"]

    def get_is_open_now(self, obj):
        return obj.is_open_at()

    def get_distance_km(self, obj):
        value = getattr(obj, "distance_km", None)
        if value is None:
            return None
        return round(float(value), 2)


class AdminRestaurantListSerializer(serializers.ModelSerializer):
    owner_name = serializers.SerializerMethodField()
    owner_email = serializers.CharField(source="owner.email", read_only=True)

    class Meta:
        model = Restaurant
        fields = (
            "id",
            "name",
            "cuisine",
            "address",
            "latitude",
            "longitude",
            "is_active",
            "owner_name",
            "owner_email",
            "created_at",
        )

    def get_owner_name(self, obj):
        if obj.owner is None:
            return ""
        return obj.owner.get_full_name() or obj.owner.username or obj.owner.email


class RestaurantDetailSerializer(serializers.ModelSerializer):
    average_rating = serializers.SerializerMethodField()
    review_count = serializers.SerializerMethodField()
    cuisine_tags = CuisineTagSerializer(many=True, read_only=True)
    operating_hours = RestaurantOperatingHourSerializer(many=True, read_only=True)
    delivery_zones = DeliveryZoneSerializer(many=True, read_only=True)
    is_open_now = serializers.SerializerMethodField()
    distance_km = serializers.SerializerMethodField()
    is_veg = serializers.SerializerMethodField()
    is_non_veg = serializers.SerializerMethodField()
    logo_image_url = serializers.SerializerMethodField()
    cover_image_url = serializers.SerializerMethodField()

    class Meta:
        model = Restaurant
        fields = (
            "id",
            "name",
            "slug",
            "cuisine",
            "cuisine_tags",
            "description",
            "address",
            "latitude",
            "longitude",
            "phone_number",
            "logo_image_url",
            "cover_image_url",
            "average_prep_time",
            "is_active",
            "is_open_now",
            "distance_km",
            "average_rating",
            "review_count",
            "is_pure_veg",
            "is_veg",
            "is_non_veg",
            "operating_hours",
            "delivery_zones",
        )

    def get_logo_image_url(self, obj):
        return absolute_file_url(self.context.get("request"), obj.logo_image)

    def get_cover_image_url(self, obj):
        return absolute_file_url(self.context.get("request"), obj.cover_image)

    def get_is_veg(self, obj):
        if obj.is_pure_veg:
            return True
        return obj.menu_items.filter(is_veg=True, is_available=True).exists()

    def get_is_non_veg(self, obj):
        if obj.is_pure_veg:
            return False
        return obj.menu_items.filter(is_veg=False, is_available=True).exists()

    def get_average_rating(self, obj):
        return round(obj.reviews.aggregate(avg=Avg("rating"))["avg"] or 0, 1)

    def get_review_count(self, obj):
        return obj.reviews.aggregate(count=Count("id"))["count"]

    def get_is_open_now(self, obj):
        return obj.is_open_at()

    def get_distance_km(self, obj):
        value = getattr(obj, "distance_km", None)
        if value is None:
            return None
        return round(float(value), 2)


class MenuItemSerializer(serializers.ModelSerializer):
    category_id = serializers.IntegerField(source="category.id", read_only=True)
    category = serializers.CharField(source="category.name", read_only=True)
    restaurant = serializers.CharField(source="restaurant.name", read_only=True)
    image_url = serializers.SerializerMethodField()

    class Meta:
        model = MenuItem
        fields = (
            "id",
            "restaurant",
            "category_id",
            "category",
            "name",
            "description",
            "image_url",
            "price",
            "is_veg",
            "is_available",
        )

    def get_image_url(self, obj):
        return absolute_file_url(self.context.get("request"), obj.image)


class RestaurantWriteSerializer(serializers.ModelSerializer):
    cuisine_tag_ids = serializers.PrimaryKeyRelatedField(
        source="cuisine_tags",
        queryset=CuisineTag.objects.all(),
        many=True,
        required=False,
    )

    class Meta:
        model = Restaurant
        fields = (
            "id",
            "name",
            "slug",
            "cuisine",
            "cuisine_tag_ids",
            "description",
            "address",
            "latitude",
            "longitude",
            "phone_number",
            "logo_image",
            "cover_image",
            "average_prep_time",
            "is_active",
        )
        read_only_fields = ("id", "slug")

    def validate_logo_image(self, value):
        return compressed_image_upload(value, max_size=(512, 512), quality=88, prefix="logo")

    def validate_cover_image(self, value):
        return compressed_image_upload(value, max_size=(1920, 1080), quality=86, prefix="cover")


class RestaurantOwnerProfileSerializer(serializers.ModelSerializer):
    owned_restaurants_count = serializers.SerializerMethodField()
    verification_status_label = serializers.CharField(source="get_verification_status_display", read_only=True)
    reviewed_by_email = serializers.CharField(source="reviewed_by.email", read_only=True)

    class Meta:
        model = RestaurantOwnerProfile
        fields = (
            "id",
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
            "verification_status",
            "verification_status_label",
            "reviewed_by_email",
            "reviewed_at",
            "rejection_reason",
            "is_onboarding_complete",
            "owned_restaurants_count",
        )
        read_only_fields = (
            "id",
            "verification_status",
            "verification_status_label",
            "reviewed_by_email",
            "reviewed_at",
            "rejection_reason",
            "is_onboarding_complete",
            "owned_restaurants_count",
        )

    def get_owned_restaurants_count(self, obj):
        return obj.user.owned_restaurants.count()


class RestaurantOwnerOnboardingSerializer(serializers.Serializer):
    business_name = serializers.CharField(max_length=150)
    legal_name = serializers.CharField(required=False, allow_blank=True, max_length=150)
    support_email = serializers.EmailField(required=False, allow_blank=True)
    support_phone = serializers.CharField(required=False, allow_blank=True, max_length=20)
    tax_id = serializers.CharField(required=False, allow_blank=True, max_length=50)
    business_registration_number = serializers.CharField(required=False, allow_blank=True, max_length=100)
    food_safety_license_number = serializers.CharField(required=False, allow_blank=True, max_length=100)
    government_id_number = serializers.CharField(required=False, allow_blank=True, max_length=100)
    business_license_document = serializers.URLField(required=False, allow_blank=True)
    food_safety_document = serializers.URLField(required=False, allow_blank=True)
    government_id_document = serializers.URLField(required=False, allow_blank=True)
    bank_account_holder_name = serializers.CharField(required=False, allow_blank=True, max_length=150)
    bank_account_last4 = serializers.RegexField(required=False, allow_blank=True, regex=r"^\d{4}$")
    restaurant_name = serializers.CharField(max_length=150)
    cuisine = serializers.CharField(required=False, allow_blank=True, max_length=100)
    description = serializers.CharField(required=False, allow_blank=True)
    address = serializers.CharField(max_length=255)
    phone_number = serializers.CharField(required=False, allow_blank=True, max_length=20)
    average_prep_time = serializers.IntegerField(required=False, min_value=1, default=30)

    def save(self, **kwargs):
        user = self.context["request"].user
        validated_data = self.validated_data

        profile, _ = RestaurantOwnerProfile.objects.update_or_create(
            user=user,
            defaults={
                "business_name": validated_data["business_name"],
                "legal_name": validated_data.get("legal_name", ""),
                "support_email": validated_data.get("support_email", ""),
                "support_phone": validated_data.get("support_phone", ""),
                "tax_id": validated_data.get("tax_id", ""),
                "business_registration_number": validated_data.get("business_registration_number", ""),
                "food_safety_license_number": validated_data.get("food_safety_license_number", ""),
                "government_id_number": validated_data.get("government_id_number", ""),
                "business_license_document": validated_data.get("business_license_document", ""),
                "food_safety_document": validated_data.get("food_safety_document", ""),
                "government_id_document": validated_data.get("government_id_document", ""),
                "bank_account_holder_name": validated_data.get("bank_account_holder_name", ""),
                "bank_account_last4": validated_data.get("bank_account_last4", ""),
                "verification_status": RestaurantOwnerProfile.VerificationStatus.PENDING,
                "reviewed_by": None,
                "reviewed_at": None,
                "rejection_reason": "",
                "is_onboarding_complete": True,
            },
        )

        if user.role != user.Role.ADMIN:
            user.role = user.Role.RESTAURANT_OWNER
            user.phone_number = validated_data.get("support_phone", user.phone_number)
            user.save(update_fields=["role", "phone_number"])

        Restaurant.objects.get_or_create(
            owner=user,
            name=validated_data["restaurant_name"],
            defaults={
                "cuisine": validated_data.get("cuisine", ""),
                "description": validated_data.get("description", ""),
                "address": validated_data["address"],
                "phone_number": validated_data.get("phone_number", ""),
                "average_prep_time": validated_data.get("average_prep_time", 30),
                "is_active": False,
            },
        )

        return profile


class CategorySerializer(serializers.ModelSerializer):
    class Meta:
        model = Category
        fields = ("id", "name", "slug")
        read_only_fields = ("id", "slug")


class MenuItemWriteSerializer(serializers.ModelSerializer):
    price = serializers.DecimalField(max_digits=10, decimal_places=2, required=True)
    
    class Meta:
        model = MenuItem
        fields = ("id", "name", "description", "image", "price", "is_veg", "is_available")
        read_only_fields = ("id",)

    def validate_image(self, value):
        return compressed_image_upload(value, max_size=(1200, 1200), quality=86, prefix="menu-item")


class CuisineTagWriteSerializer(serializers.ModelSerializer):
    class Meta:
        model = CuisineTag
        fields = ("id", "name", "slug")
        read_only_fields = ("id", "slug")
