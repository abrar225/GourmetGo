from django.contrib import admin

from .models import Coupon, CouponRedemption


@admin.register(Coupon)
class CouponAdmin(admin.ModelAdmin):
    list_display = ("code", "title", "restaurant", "discount_type", "discount_value", "is_active")
    list_filter = ("discount_type", "is_active")
    search_fields = ("code", "title", "restaurant__name")


@admin.register(CouponRedemption)
class CouponRedemptionAdmin(admin.ModelAdmin):
    list_display = ("coupon", "user", "order", "discount_amount", "redeemed_at")
    search_fields = ("coupon__code", "user__email", "order__id")
