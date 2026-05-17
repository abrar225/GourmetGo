from django.urls import path

from .views import (
    AdminRestaurantActionView,
    AdminRestaurantListView,
    CategoryListView,
    CuisineTagListView,
    TomTomNearbyRestaurantView,
    OwnerDeliveryZoneDetailView,
    OwnerDeliveryZoneListCreateView,
    OwnerRestaurantAnalyticsView,
    OwnerMenuItemDetailView,
    OwnerMenuItemListCreateView,
    OwnerOperatingHourDetailView,
    OwnerOperatingHourListCreateView,
    OwnerRestaurantFinancialSummaryView,
    RestaurantOwnerOnboardingView,
    OwnerRestaurantDetailView,
    OwnerRestaurantListCreateView,
    RestaurantDetailView,
    RestaurantListView,
    RestaurantMenuView,
)

app_name = "restaurants"

urlpatterns = [
    path("", RestaurantListView.as_view(), name="list"),
    path("admin/all/", AdminRestaurantListView.as_view(), name="admin-list"),
    path("admin/<int:pk>/action/", AdminRestaurantActionView.as_view(), name="admin-action"),
    path("nearby-tomtom/", TomTomNearbyRestaurantView.as_view(), name="nearby-tomtom"),
    path("nearby-google/", TomTomNearbyRestaurantView.as_view(), name="nearby-google"),
    path("categories/", CategoryListView.as_view(), name="category-list"),
    path("cuisine-tags/", CuisineTagListView.as_view(), name="cuisine-tag-list"),
    path("onboarding/", RestaurantOwnerOnboardingView.as_view(), name="owner-onboarding"),
    path("<int:pk>/", RestaurantDetailView.as_view(), name="detail"),
    path("<int:restaurant_id>/menu/", RestaurantMenuView.as_view(), name="menu"),
    path("manage/", OwnerRestaurantListCreateView.as_view(), name="manage-list"),
    path("manage/<int:pk>/", OwnerRestaurantDetailView.as_view(), name="manage-detail"),
    path("manage/<int:restaurant_id>/analytics/", OwnerRestaurantAnalyticsView.as_view(), name="manage-analytics"),
    path(
        "manage/<int:restaurant_id>/financial-summary/",
        OwnerRestaurantFinancialSummaryView.as_view(),
        name="manage-financial-summary",
    ),
    path(
        "manage/<int:restaurant_id>/operating-hours/",
        OwnerOperatingHourListCreateView.as_view(),
        name="manage-operating-hours-list",
    ),
    path(
        "manage/<int:restaurant_id>/operating-hours/<int:pk>/",
        OwnerOperatingHourDetailView.as_view(),
        name="manage-operating-hours-detail",
    ),
    path(
        "manage/<int:restaurant_id>/delivery-zones/",
        OwnerDeliveryZoneListCreateView.as_view(),
        name="manage-delivery-zones-list",
    ),
    path(
        "manage/<int:restaurant_id>/delivery-zones/<int:pk>/",
        OwnerDeliveryZoneDetailView.as_view(),
        name="manage-delivery-zones-detail",
    ),
    path("manage/<int:restaurant_id>/menu-items/", OwnerMenuItemListCreateView.as_view(), name="manage-menu-list"),
    path("manage/<int:restaurant_id>/menu-items/<int:pk>/", OwnerMenuItemDetailView.as_view(), name="manage-menu-detail"),
]
