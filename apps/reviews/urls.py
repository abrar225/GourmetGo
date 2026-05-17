from django.urls import path

from .views import RestaurantReviewListView, ReviewCreateView

app_name = "reviews"

urlpatterns = [
    path("restaurant/<int:restaurant_id>/", RestaurantReviewListView.as_view(), name="restaurant-list"),
    path("", ReviewCreateView.as_view(), name="create"),
]
