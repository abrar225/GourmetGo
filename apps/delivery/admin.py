from django.contrib import admin

from .models import DeliveryAssignment, DeliveryPartnerProfile, DeliveryTrackingEvent


@admin.register(DeliveryPartnerProfile)
class DeliveryPartnerProfileAdmin(admin.ModelAdmin):
    list_display = (
        "user",
        "vehicle_type",
        "verification_status",
        "current_status",
        "is_available",
        "reviewed_at",
        "last_active_at",
    )
    list_filter = ("vehicle_type", "verification_status", "current_status", "is_available")
    search_fields = ("user__email", "current_location")
    actions = ("approve_selected_profiles", "reject_selected_profiles")

    @admin.action(description="Approve selected delivery-partner profiles")
    def approve_selected_profiles(self, request, queryset):
        for profile in queryset:
            profile.verification_status = profile.VerificationStatus.APPROVED
            profile.rejection_reason = ""
            profile.reviewed_by = request.user
            profile.current_status = profile.Status.AVAILABLE
            profile.is_available = True
            profile.save(
                update_fields=[
                    "verification_status",
                    "rejection_reason",
                    "reviewed_by",
                    "current_status",
                    "is_available",
                    "reviewed_at",
                    "last_active_at",
                ]
            )

    @admin.action(description="Reject selected delivery-partner profiles")
    def reject_selected_profiles(self, request, queryset):
        for profile in queryset:
            profile.verification_status = profile.VerificationStatus.REJECTED
            if not profile.rejection_reason:
                profile.rejection_reason = "Rejected by administrator."
            profile.reviewed_by = request.user
            profile.current_status = profile.Status.OFFLINE
            profile.is_available = False
            profile.save(
                update_fields=[
                    "verification_status",
                    "rejection_reason",
                    "reviewed_by",
                    "current_status",
                    "is_available",
                    "reviewed_at",
                    "last_active_at",
                ]
            )


@admin.register(DeliveryAssignment)
class DeliveryAssignmentAdmin(admin.ModelAdmin):
    list_display = ("order", "partner", "status", "assigned_at", "delivered_at")
    list_filter = ("status",)
    search_fields = ("order__user__email", "partner__email", "order__restaurant__name")


@admin.register(DeliveryTrackingEvent)
class DeliveryTrackingEventAdmin(admin.ModelAdmin):
    list_display = ("assignment", "event_type", "recorded_at")
    list_filter = ("event_type",)
    search_fields = ("assignment__order__id", "assignment__partner__email", "message", "location_text")
