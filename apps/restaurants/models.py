from decimal import Decimal

from django.conf import settings
from django.db import models
from django.utils import timezone
from django.utils.text import slugify


def restaurant_logo_upload_path(instance, filename):
    restaurant_id = instance.pk or "new"
    return f"gourmego/restaurants/{restaurant_id}/brand/logo/{filename}"


def restaurant_cover_upload_path(instance, filename):
    restaurant_id = instance.pk or "new"
    return f"gourmego/restaurants/{restaurant_id}/brand/cover/{filename}"


def menu_item_image_upload_path(instance, filename):
    restaurant_id = instance.restaurant_id or "unassigned"
    return f"gourmego/restaurants/{restaurant_id}/menu-items/{filename}"


class Category(models.Model):
    name = models.CharField(max_length=100, unique=True)
    slug = models.SlugField(max_length=120, unique=True, blank=True)

    class Meta:
        ordering = ("name",)
        verbose_name_plural = "categories"

    def save(self, *args, **kwargs):
        if not self.slug:
            self.slug = slugify(self.name)
        super().save(*args, **kwargs)

    def __str__(self):
        return self.name


class CuisineTag(models.Model):
    name = models.CharField(max_length=100, unique=True)
    slug = models.SlugField(max_length=120, unique=True, blank=True)

    class Meta:
        ordering = ("name",)

    def save(self, *args, **kwargs):
        if not self.slug:
            self.slug = slugify(self.name)
        super().save(*args, **kwargs)

    def __str__(self):
        return self.name


class RestaurantOwnerProfile(models.Model):
    class VerificationStatus(models.TextChoices):
        PENDING = "pending", "Pending"
        APPROVED = "approved", "Approved"
        REJECTED = "rejected", "Rejected"

    user = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="restaurant_owner_profile",
    )
    business_name = models.CharField(max_length=150)
    legal_name = models.CharField(max_length=150, blank=True)
    support_email = models.EmailField(blank=True)
    support_phone = models.CharField(max_length=20, blank=True)
    tax_id = models.CharField(max_length=50, blank=True)
    business_registration_number = models.CharField(max_length=100, blank=True)
    food_safety_license_number = models.CharField(max_length=100, blank=True)
    government_id_number = models.CharField(max_length=100, blank=True)
    business_license_document = models.URLField(blank=True)
    food_safety_document = models.URLField(blank=True)
    government_id_document = models.URLField(blank=True)
    bank_account_holder_name = models.CharField(max_length=150, blank=True)
    bank_account_last4 = models.CharField(max_length=4, blank=True)
    verification_status = models.CharField(
        max_length=16,
        choices=VerificationStatus.choices,
        default=VerificationStatus.PENDING,
    )
    reviewed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="reviewed_restaurant_owner_profiles",
    )
    reviewed_at = models.DateTimeField(null=True, blank=True)
    rejection_reason = models.TextField(blank=True)
    is_onboarding_complete = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ("user__email",)

    def __str__(self):
        return f"Owner profile for {self.user.email}"


class Restaurant(models.Model):
    owner = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="owned_restaurants",
        null=True,
        blank=True,
    )
    name = models.CharField(max_length=150)
    slug = models.SlugField(max_length=170, unique=True, blank=True)
    cuisine = models.CharField(max_length=100, blank=True)
    cuisine_tags = models.ManyToManyField(CuisineTag, blank=True, related_name="restaurants")
    description = models.TextField(blank=True)
    address = models.CharField(max_length=255)
    latitude = models.DecimalField(max_digits=9, decimal_places=6, null=True, blank=True)
    longitude = models.DecimalField(max_digits=9, decimal_places=6, null=True, blank=True)
    phone_number = models.CharField(max_length=20, blank=True)
    logo_image = models.ImageField(upload_to=restaurant_logo_upload_path, blank=True)
    cover_image = models.ImageField(upload_to=restaurant_cover_upload_path, blank=True)
    average_prep_time = models.PositiveIntegerField(default=30)
    is_pure_veg = models.BooleanField(default=False)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ("name",)

    def save(self, *args, **kwargs):
        if not self.slug:
            self.slug = slugify(self.name)
        super().save(*args, **kwargs)

    def is_open_at(self, moment=None):
        if not self.is_active:
            return False

        local_moment = timezone.localtime(moment or timezone.now())
        operating_hours = list(self.operating_hours.all())
        if not operating_hours:
            return True

        current_day = local_moment.weekday()
        current_time = local_moment.time()
        for operating_hour in operating_hours:
            if operating_hour.day_of_week != current_day or operating_hour.is_closed:
                continue
            if operating_hour.opens_at <= current_time <= operating_hour.closes_at:
                return True
        return False

    def get_delivery_zone_for_postal_code(self, postal_code):
        if not postal_code:
            return None

        for zone in self.delivery_zones.filter(is_active=True):
            if zone.supports_postal_code(postal_code):
                return zone
        return None

    def supports_delivery_to(self, address):
        if not self.delivery_zones.filter(is_active=True).exists():
            return True
        return self.get_delivery_zone_for_postal_code(address.postal_code) is not None

    def get_delivery_fee_for_address(self, *, address, subtotal):
        zone = self.get_delivery_zone_for_postal_code(address.postal_code)
        if zone is None:
            if self.delivery_zones.filter(is_active=True).exists():
                raise ValueError("This restaurant does not deliver to the selected postal code.")
            return Decimal("0.00"), None
        return zone.calculate_delivery_fee(subtotal=subtotal), zone

    def __str__(self):
        return self.name


class RestaurantOperatingHour(models.Model):
    class DayOfWeek(models.IntegerChoices):
        MONDAY = 0, "Monday"
        TUESDAY = 1, "Tuesday"
        WEDNESDAY = 2, "Wednesday"
        THURSDAY = 3, "Thursday"
        FRIDAY = 4, "Friday"
        SATURDAY = 5, "Saturday"
        SUNDAY = 6, "Sunday"

    restaurant = models.ForeignKey(Restaurant, on_delete=models.CASCADE, related_name="operating_hours")
    day_of_week = models.IntegerField(choices=DayOfWeek.choices)
    opens_at = models.TimeField()
    closes_at = models.TimeField()
    is_closed = models.BooleanField(default=False)

    class Meta:
        ordering = ("restaurant", "day_of_week", "opens_at")
        constraints = [
            models.UniqueConstraint(
                fields=("restaurant", "day_of_week"),
                name="unique_restaurant_operating_day",
            )
        ]

    def __str__(self):
        return f"{self.restaurant.name} - {self.get_day_of_week_display()}"


class DeliveryZone(models.Model):
    restaurant = models.ForeignKey(Restaurant, on_delete=models.CASCADE, related_name="delivery_zones")
    name = models.CharField(max_length=120)
    postal_codes = models.TextField(help_text="Comma-separated postal codes served by this restaurant.")
    delivery_fee = models.DecimalField(max_digits=8, decimal_places=2, default=0)
    min_order_value = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    free_delivery_threshold = models.DecimalField(max_digits=10, decimal_places=2, null=True, blank=True)
    is_active = models.BooleanField(default=True)

    class Meta:
        ordering = ("restaurant", "name")
        constraints = [
            models.UniqueConstraint(fields=("restaurant", "name"), name="unique_restaurant_delivery_zone_name")
        ]

    def normalized_postal_codes(self):
        return {
            code.strip().lower()
            for code in self.postal_codes.split(",")
            if code.strip()
        }

    def supports_postal_code(self, postal_code):
        return postal_code.strip().lower() in self.normalized_postal_codes()

    def calculate_delivery_fee(self, *, subtotal):
        subtotal = Decimal(subtotal)
        if self.free_delivery_threshold is not None and subtotal >= self.free_delivery_threshold:
            return Decimal("0.00")
        return self.delivery_fee

    def __str__(self):
        return f"{self.restaurant.name} - {self.name}"


class MenuItem(models.Model):
    restaurant = models.ForeignKey(Restaurant, on_delete=models.CASCADE, related_name="menu_items")
    category = models.ForeignKey(
        Category,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="menu_items",
    )
    name = models.CharField(max_length=150)
    description = models.TextField(blank=True)
    image = models.ImageField(upload_to=menu_item_image_upload_path, blank=True)
    price = models.DecimalField(max_digits=8, decimal_places=2)
    is_veg = models.BooleanField(default=True)
    is_available = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ("name",)
        unique_together = ("restaurant", "name")

    def __str__(self):
        return f"{self.name} ({self.restaurant.name})"
