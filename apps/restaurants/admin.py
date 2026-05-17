from django.contrib import admin

from .models import Category, MenuItem, Restaurant, RestaurantOwnerProfile


@admin.register(Category)
class CategoryAdmin(admin.ModelAdmin):
    list_display = ("name", "slug")
    search_fields = ("name",)
    prepopulated_fields = {"slug": ("name",)}


class MenuItemInline(admin.TabularInline):
    model = MenuItem
    fields = ("category", "name", "description", "image", "price", "is_veg", "is_available")
    extra = 1


@admin.register(Restaurant)
class RestaurantAdmin(admin.ModelAdmin):
    list_display = ("name", "owner", "cuisine", "address", "phone_number", "is_active")
    fields = (
        "owner",
        "name",
        "slug",
        "cuisine",
        "cuisine_tags",
        "description",
        "address",
        "latitude",
        "longitude",
        "phone_number",
        "logo_image",
        "cover_image",
        "average_prep_time",
        "is_pure_veg",
        "is_active",
    )
    list_filter = ("is_active",)
    search_fields = ("name", "address", "owner__email")
    prepopulated_fields = {"slug": ("name",)}
    inlines = [MenuItemInline]


@admin.register(MenuItem)
class MenuItemAdmin(admin.ModelAdmin):
    list_display = ("name", "restaurant", "category", "price", "is_available")
    list_filter = ("is_available", "category")
    search_fields = ("name", "restaurant__name")
    fields = ("restaurant", "category", "name", "description", "image", "price", "is_veg", "is_available")


@admin.register(RestaurantOwnerProfile)
class RestaurantOwnerProfileAdmin(admin.ModelAdmin):
    list_display = (
        "user",
        "business_name",
        "support_email",
        "support_phone",
        "verification_status",
        "is_onboarding_complete",
        "reviewed_at",
    )
    list_filter = ("verification_status", "is_onboarding_complete")
    search_fields = ("user__email", "business_name", "support_email", "support_phone", "tax_id")
    actions = ("approve_selected_profiles", "reject_selected_profiles")

    @admin.action(description="Approve selected restaurant-owner profiles")
    def approve_selected_profiles(self, request, queryset):
        for profile in queryset:
            profile.verification_status = profile.VerificationStatus.APPROVED
            profile.reviewed_by = request.user
            profile.rejection_reason = ""
            profile.save(update_fields=["verification_status", "reviewed_by", "rejection_reason", "reviewed_at", "updated_at"])
            profile.user.owned_restaurants.update(is_active=True)

    @admin.action(description="Reject selected restaurant-owner profiles")
    def reject_selected_profiles(self, request, queryset):
        for profile in queryset:
            profile.verification_status = profile.VerificationStatus.REJECTED
            profile.reviewed_by = request.user
            if not profile.rejection_reason:
                profile.rejection_reason = "Rejected by administrator."
            profile.save(update_fields=["verification_status", "reviewed_by", "rejection_reason", "reviewed_at", "updated_at"])
            profile.user.owned_restaurants.update(is_active=False)
