from rest_framework import serializers

from .models import Review


class ReviewSerializer(serializers.ModelSerializer):
    customer_name = serializers.SerializerMethodField()

    class Meta:
        model = Review
        fields = ("id", "customer_name", "rating", "comment", "created_at")

    def get_customer_name(self, obj):
        return obj.user.first_name or obj.user.username or obj.user.email.split("@")[0]


class ReviewWriteSerializer(serializers.ModelSerializer):
    class Meta:
        model = Review
        fields = ("restaurant", "rating", "comment")

    def validate_rating(self, value):
        if value < 1 or value > 5:
            raise serializers.ValidationError("Rating must be between 1 and 5.")
        return value

    def validate(self, attrs):
        request = self.context["request"]
        if Review.objects.filter(user=request.user, restaurant=attrs["restaurant"]).exists():
            raise serializers.ValidationError({"restaurant": "You have already reviewed this restaurant."})
        return attrs
