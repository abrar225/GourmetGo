from rest_framework import generics, permissions
from rest_framework.exceptions import ValidationError

from apps.orders.models import Order

from .models import Review
from .serializers import ReviewSerializer, ReviewWriteSerializer


class RestaurantReviewListView(generics.ListAPIView):
    serializer_class = ReviewSerializer
    permission_classes = [permissions.AllowAny]

    def get_queryset(self):
        return Review.objects.filter(restaurant_id=self.kwargs["restaurant_id"]).select_related("user", "restaurant")


class ReviewCreateView(generics.CreateAPIView):
    serializer_class = ReviewWriteSerializer
    permission_classes = [permissions.IsAuthenticated]

    def perform_create(self, serializer):
        restaurant = serializer.validated_data["restaurant"]
        order = (
            Order.objects.filter(
                user=self.request.user,
                restaurant=restaurant,
                status=Order.Status.DELIVERED,
            )
            .order_by("-created_at")
            .first()
        )
        if not order:
            raise ValidationError({"restaurant": "You can only review restaurants after a delivered order."})
        serializer.save(user=self.request.user, order=order)
