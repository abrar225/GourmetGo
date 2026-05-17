from django.contrib import admin

from .models import AuditLog


@admin.register(AuditLog)
class AuditLogAdmin(admin.ModelAdmin):
    list_display = ("method", "path", "status_code", "user", "request_id", "created_at")
    list_filter = ("method", "status_code")
    search_fields = ("path", "user__email", "request_id", "ip_address")
    readonly_fields = ("request_body",)
