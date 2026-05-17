from django.urls import path

from .views import (
    AvailableDeliveryPartnerListView,
    DeliveryAssignmentAutoCreateView,
    DeliveryAssignmentCreateView,
    DeliveryAssignmentListView,
    DeliveryAssignmentLocationUpdateView,
    DeliveryAssignmentStatusUpdateView,
    DeliveryAssignmentTrackingView,
    DeliveryPartnerProfileView,
    RiderDashboardStatsView,
    RiderEarningsGraphView,
    DeliveryReviewListView,
    SupportTicketListCreateView,
)

app_name = "delivery"

urlpatterns = [
    path("me/", DeliveryPartnerProfileView.as_view(), name="me"),
    path("partners/", AvailableDeliveryPartnerListView.as_view(), name="partners"),
    path("assignments/", DeliveryAssignmentListView.as_view(), name="assignment-list"),
    path("assignments/<int:pk>/tracking/", DeliveryAssignmentTrackingView.as_view(), name="assignment-tracking"),
    path("assignments/<int:pk>/location/", DeliveryAssignmentLocationUpdateView.as_view(), name="assignment-location"),
    path("assignments/<int:pk>/status/", DeliveryAssignmentStatusUpdateView.as_view(), name="assignment-status"),
    path("orders/<int:order_id>/assign/", DeliveryAssignmentCreateView.as_view(), name="assign-order"),
    path("orders/<int:order_id>/auto-assign/", DeliveryAssignmentAutoCreateView.as_view(), name="auto-assign-order"),
    path("dashboard-stats/", RiderDashboardStatsView.as_view(), name="dashboard-stats"),
    path("earnings-graph/", RiderEarningsGraphView.as_view(), name="earnings-graph"),
    path("reviews/", DeliveryReviewListView.as_view(), name="review-list"),
    path("support/", SupportTicketListCreateView.as_view(), name="support-list-create"),
]
