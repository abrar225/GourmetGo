from django.contrib import admin

from .models import Order, OrderChatMessage, OrderItem


class OrderItemInline(admin.TabularInline):
    model = OrderItem
    extra = 0
    readonly_fields = ("menu_item_name", "quantity", "unit_price", "total_price")


@admin.register(Order)
class OrderAdmin(admin.ModelAdmin):
    list_display = ("id", "user", "restaurant", "status", "total", "created_at")
    list_filter = ("status", "restaurant")
    search_fields = ("user__email", "restaurant__name", "delivery_address_text")
    inlines = [OrderItemInline]


@admin.register(OrderItem)
class OrderItemAdmin(admin.ModelAdmin):
    list_display = ("order", "menu_item_name", "quantity", "total_price")


@admin.register(OrderChatMessage)
class OrderChatMessageAdmin(admin.ModelAdmin):
    list_display = ("id", "order", "sender", "created_at")
    search_fields = ("order__id", "sender__email", "message")
