import math
from decimal import Decimal
import requests
from django.conf import settings
from django.db.models import Count, Q, Sum
from django.db.models.deletion import ProtectedError
from django.db.models.functions import TruncDate
from django.shortcuts import get_object_or_404
from rest_framework import generics, permissions, status
from rest_framework.exceptions import PermissionDenied
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.orders.models import Order, OrderItem
from apps.payments.models import Payment, SettlementReconEntry

from .models import (
    Category,
    CuisineTag,
    DeliveryZone,
    MenuItem,
    Restaurant,
    RestaurantOperatingHour,
    RestaurantOwnerProfile,
)
from .serializers import (
    AdminRestaurantListSerializer,
    CategorySerializer,
    CuisineTagSerializer,
    CuisineTagWriteSerializer,
    DeliveryZoneSerializer,
    MenuItemSerializer,
    MenuItemWriteSerializer,
    RestaurantDetailSerializer,
    RestaurantListSerializer,
    RestaurantOperatingHourSerializer,
    RestaurantOwnerOnboardingSerializer,
    RestaurantOwnerProfileSerializer,
    RestaurantWriteSerializer,
)


class IsRestaurantOwner(permissions.BasePermission):
    def has_permission(self, request, view):
        if not request.user.is_authenticated:
            return False
        if request.user.role == request.user.Role.ADMIN:
            return True
        if request.user.role != request.user.Role.RESTAURANT_OWNER:
            return False

        profile = getattr(request.user, "restaurant_owner_profile", None)
        return (
            profile is not None
            and profile.verification_status == RestaurantOwnerProfile.VerificationStatus.APPROVED
        )


def _get_managed_restaurant(user, restaurant_id):
    queryset = Restaurant.objects.all()
    if user.role != user.Role.ADMIN:
        queryset = queryset.filter(owner=user)
    restaurant = queryset.filter(pk=restaurant_id).first()
    if restaurant is None:
        raise PermissionDenied("You can only manage your own restaurants.")
    return restaurant


def _money(value):
    return f"{Decimal(value or 0).quantize(Decimal('0.01'))}"


class RestaurantListView(generics.ListAPIView):
    serializer_class = RestaurantListSerializer
    permission_classes = [permissions.AllowAny]

    def get_queryset(self):
        queryset = (
            Restaurant.objects.filter(is_active=True)
            .prefetch_related("cuisine_tags", "operating_hours", "delivery_zones")
            .distinct()
        )
        search_term = self.request.query_params.get("q", "").strip()
        cuisine_tag = self.request.query_params.get("cuisine_tag", "").strip()
        category = self.request.query_params.get("category", "").strip()

        if search_term:
            queryset = queryset.filter(
                Q(name__icontains=search_term)
                | Q(description__icontains=search_term)
                | Q(cuisine__icontains=search_term)
                | Q(cuisine_tags__name__icontains=search_term)
                | Q(menu_items__name__icontains=search_term)
                | Q(menu_items__category__name__icontains=search_term)
            )
        if cuisine_tag:
            tags = [t.strip() for t in cuisine_tag.split(",") if t.strip()]
            if tags:
                tag_filters = Q()
                for tag in tags:
                    tag_filters |= (
                        Q(cuisine_tags__slug__iexact=tag)
                        | Q(cuisine_tags__name__iexact=tag)
                        | Q(cuisine__icontains=tag)
                    )
                queryset = queryset.filter(tag_filters)
        if category:
            queryset = queryset.filter(
                Q(menu_items__category__slug__iexact=category)
                | Q(menu_items__category__name__iexact=category)
            )

        food_preference = self.request.query_params.get("food_preference", "").strip().lower()
        if food_preference == "veg":
            # Show only pure veg restaurants or mixed restaurants but only if they have veg items
            # To be "strict", we'll only show pure veg if that's what "Vegetarian" means to the user
            # but let's try showing mixed restaurants but ensuring search matches only veg items.
            queryset = queryset.filter(
                Q(is_pure_veg=True) | Q(menu_items__is_veg=True, menu_items__is_available=True)
            ).distinct()
            
            if search_term:
                # If searching in Veg mode, only match items that are Veg
                queryset = queryset.filter(
                    Q(name__icontains=search_term)
                    | Q(description__icontains=search_term)
                    | Q(cuisine__icontains=search_term)
                    | Q(cuisine_tags__name__icontains=search_term)
                    | Q(menu_items__name__icontains=search_term, menu_items__is_veg=True)
                ).distinct()
        elif food_preference == "non_veg":
            # Show only restaurants that have non-veg items
            queryset = queryset.filter(
                is_pure_veg=False, menu_items__is_veg=False, menu_items__is_available=True
            ).distinct()
            
            if search_term:
                queryset = queryset.filter(
                    Q(name__icontains=search_term)
                    | Q(description__icontains=search_term)
                    | Q(cuisine__icontains=search_term)
                    | Q(cuisine_tags__name__icontains=search_term)
                    | Q(menu_items__name__icontains=search_term, menu_items__is_veg=False)
                ).distinct()

        restaurants = list(queryset)
        if self.request.query_params.get("open_now", "").lower() in {"1", "true", "yes"}:
            restaurants = [restaurant for restaurant in restaurants if restaurant.is_open_at()]

        postal_code = self.request.query_params.get("postal_code", "").strip()
        if postal_code:
            restaurants = [
                restaurant
                for restaurant in restaurants
                if restaurant.supports_delivery_to(type("AddressLike", (), {"postal_code": postal_code})())
            ]

        lat = self.request.query_params.get("lat", "").strip()
        lng = self.request.query_params.get("lng", "").strip()
        radius_km = self.request.query_params.get("radius_km", "").strip() or "30"
        if lat and lng:
            try:
                user_lat = float(lat)
                user_lng = float(lng)
                if not (-90 <= user_lat <= 90) or not (-180 <= user_lng <= 180):
                    return restaurants
                radius = max(float(radius_km), 0.1)
            except ValueError:
                return restaurants

            filtered_restaurants = []
            for restaurant in restaurants:
                if restaurant.latitude is None or restaurant.longitude is None:
                    continue
                distance = self._distance_km(
                    user_lat,
                    user_lng,
                    float(restaurant.latitude),
                    float(restaurant.longitude),
                )
                if distance <= radius:
                    restaurant.distance_km = distance
                    filtered_restaurants.append(restaurant)

            filtered_restaurants.sort(key=lambda item: item.distance_km)
            return filtered_restaurants

        return restaurants

    @staticmethod
    def _distance_km(lat1, lng1, lat2, lng2):
        earth_radius_km = 6371.0
        lat1_rad = math.radians(lat1)
        lat2_rad = math.radians(lat2)
        delta_lat = math.radians(lat2 - lat1)
        delta_lng = math.radians(lng2 - lng1)
        a = (
            math.sin(delta_lat / 2) ** 2
            + math.cos(lat1_rad) * math.cos(lat2_rad) * math.sin(delta_lng / 2) ** 2
        )
        c = 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))
        return earth_radius_km * c


class AdminRestaurantListView(generics.ListAPIView):
    serializer_class = AdminRestaurantListSerializer
    permission_classes = [permissions.IsAdminUser]
    queryset = Restaurant.objects.select_related("owner").all().order_by("-created_at")


class AdminRestaurantActionView(APIView):
    permission_classes = [permissions.IsAdminUser]

    allowed_actions = {"activate", "deactivate", "delete"}

    def post(self, request, pk):
        restaurant = get_object_or_404(Restaurant.objects.select_related("owner"), pk=pk)
        action = str(request.data.get("action", "")).strip().lower()

        if action not in self.allowed_actions:
            return Response(
                {"detail": "Choose a valid restaurant action."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if action == "delete":
            try:
                restaurant.delete()
            except ProtectedError:
                restaurant.is_active = False
                restaurant.save(update_fields=["is_active", "updated_at"])
                payload = AdminRestaurantListSerializer(restaurant).data
                payload["detail"] = "This restaurant has protected order history, so it was suspended instead of permanently deleted."
                return Response(payload, status=status.HTTP_200_OK)
            return Response(status=status.HTTP_204_NO_CONTENT)

        restaurant.is_active = action == "activate"
        restaurant.save(update_fields=["is_active", "updated_at"])
        return Response(AdminRestaurantListSerializer(restaurant).data, status=status.HTTP_200_OK)


class RestaurantDetailView(generics.RetrieveAPIView):
    serializer_class = RestaurantDetailSerializer
    permission_classes = [permissions.AllowAny]

    def get_queryset(self):
        return Restaurant.objects.filter(is_active=True).prefetch_related(
            "cuisine_tags",
            "operating_hours",
            "delivery_zones",
        )


class RestaurantMenuView(generics.ListAPIView):
    serializer_class = MenuItemSerializer
    permission_classes = [permissions.AllowAny]

    def get_queryset(self):
        return MenuItem.objects.filter(
            restaurant_id=self.kwargs["restaurant_id"],
            restaurant__is_active=True,
            is_available=True,
        ).select_related("category", "restaurant")


class CategoryListView(generics.ListAPIView):
    queryset = Category.objects.all()
    serializer_class = CategorySerializer
    permission_classes = [permissions.AllowAny]


class CuisineTagListView(generics.ListAPIView):
    queryset = CuisineTag.objects.all()
    serializer_class = CuisineTagSerializer
    permission_classes = [permissions.AllowAny]


class TomTomNearbyRestaurantView(APIView):
    permission_classes = [permissions.AllowAny]

    def get(self, request, *args, **kwargs):
        import logging
        logger = logging.getLogger(__name__)
        
        try:
            raw_lat = request.query_params.get("lat", "").strip()
            raw_lng = request.query_params.get("lng", "").strip()

            if not raw_lat or not raw_lng:
                return Response({"error": "lat and lng are required."}, status=400)
            try:
                lat = float(raw_lat)
                lng = float(raw_lng)
                if not (-90 <= lat <= 90) or not (-180 <= lng <= 180):
                    raise ValueError
            except (ValueError, TypeError):
                return Response({"error": "lat must be -90 to 90, lng must be -180 to 180."}, status=400)
            if not settings.TOMTOM_API_KEY:
                return Response({"error": "TomTom API key is not configured."}, status=503)

            logger.debug("Calling TomTom Category Search API")
            
            url = "https://api.tomtom.com/search/2/categorySearch/.json"
            params = {
                "categorySet": "7313",
                "lat": lat,
                "lon": lng,
                "radius": 5000,
                "limit": 10,
            }
            
            response = requests.get(url, params=params, headers={"X-TomTom-API-Key": settings.TOMTOM_API_KEY}, timeout=10)
            logger.debug("TomTom category search completed")
            response.raise_for_status()
            payload = response.json()
            
            if payload.get("errorCode"):
                error_msg = payload.get("errorMessage") or payload.get("errorCode")
                return Response({"error": "Nearby restaurant search failed."}, status=503)

            results = []
            for place in payload.get("results", [])[:10]:
                pt = place.get("point", {})
                address = place.get("address", {})
                result = {
                    "place_id": place.get("id", ""),
                    "name": place.get("poi", {}).get("name", ""),
                    "address": address.get("freeformAddress", ""),
                    "rating": place.get("score", None),
                    "user_ratings_total": place.get("rating", 0) or 0,
                    "is_open_now": place.get("openingHours", {}).get("isOpen", None),
                    "price_level": place.get("price", None),
                    "types": [place.get("poi", {}).get("category", "")],
                    "location": {"lat": pt.get("lat"), "lng": pt.get("lon")},
                }
                results.append(result)

            logger.debug("TomTom nearby results processed")
            return Response({"results": results, "source": "tomtom"})
            
        except Exception as e:
            logger.error(f"TomTomNearbyRestaurantView error: {str(e)}")
            return Response({"error": "Error fetching nearby restaurants."}, status=500)


class RestaurantOwnerOnboardingView(generics.GenericAPIView):
    permission_classes = [permissions.IsAuthenticated]

    def get_serializer_class(self):
        if self.request.method == "GET":
            return RestaurantOwnerProfileSerializer
        return RestaurantOwnerOnboardingSerializer

    def get(self, request, *args, **kwargs):
        profile = RestaurantOwnerProfile.objects.filter(user=request.user).first()
        if profile is None:
            payload = {
                "business_name": "",
                "legal_name": "",
                "support_email": request.user.email,
                "support_phone": request.user.phone_number,
                "tax_id": "",
                "business_registration_number": "",
                "food_safety_license_number": "",
                "government_id_number": "",
                "business_license_document": "",
                "food_safety_document": "",
                "government_id_document": "",
                "bank_account_holder_name": "",
                "bank_account_last4": "",
                "verification_status": RestaurantOwnerProfile.VerificationStatus.PENDING,
                "verification_status_label": "Pending",
                "reviewed_by_email": "",
                "reviewed_at": None,
                "rejection_reason": "",
                "is_onboarding_complete": False,
                "owned_restaurants_count": request.user.owned_restaurants.count(),
            }
            return Response(payload)
        return Response(RestaurantOwnerProfileSerializer(profile).data)

    def post(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data, context={"request": request})
        serializer.is_valid(raise_exception=True)
        profile = serializer.save()
        return Response(RestaurantOwnerProfileSerializer(profile).data, status=201)


class OwnerRestaurantListCreateView(generics.ListCreateAPIView):
    permission_classes = [IsRestaurantOwner]

    def get_queryset(self):
        return Restaurant.objects.filter(owner=self.request.user)

    def get_serializer_class(self):
        if self.request.method == "POST":
            return RestaurantWriteSerializer
        return RestaurantDetailSerializer

    def perform_create(self, serializer):
        serializer.save(owner=self.request.user)


class OwnerRestaurantDetailView(generics.RetrieveUpdateDestroyAPIView):
    permission_classes = [IsRestaurantOwner]
    serializer_class = RestaurantWriteSerializer

    def get_queryset(self):
        return Restaurant.objects.filter(owner=self.request.user)


class OwnerRestaurantAnalyticsView(APIView):
    permission_classes = [IsRestaurantOwner]

    def get(self, request, restaurant_id):
        restaurant = _get_managed_restaurant(request.user, restaurant_id)
        completed_statuses = [Order.Status.DELIVERED, Order.Status.PICKED_UP]
        completed_orders = Order.objects.filter(
            restaurant=restaurant,
            status__in=completed_statuses,
        )
        gross_revenue = completed_orders.aggregate(total=Sum("total"))["total"] or Decimal("0.00")
        completed_count = completed_orders.count()
        average_ticket = gross_revenue / completed_count if completed_count else Decimal("0.00")

        top_items = (
            OrderItem.objects.filter(order__restaurant=restaurant, order__status__in=completed_statuses)
            .values("menu_item_name")
            .annotate(quantity=Sum("quantity"), revenue=Sum("total_price"))
            .order_by("-quantity", "-revenue", "menu_item_name")[:8]
        )
        daily_revenue = (
            completed_orders.annotate(day=TruncDate("created_at"))
            .values("day")
            .annotate(revenue=Sum("total"), orders=Count("id"))
            .order_by("day")
        )

        return Response(
            {
                "restaurant_id": restaurant.id,
                "restaurant_name": restaurant.name,
                "completed_order_count": completed_count,
                "gross_revenue": _money(gross_revenue),
                "average_ticket_size": _money(average_ticket),
                "top_items": [
                    {
                        "name": item["menu_item_name"],
                        "quantity": item["quantity"] or 0,
                        "revenue": _money(item["revenue"]),
                    }
                    for item in top_items
                ],
                "daily_revenue": [
                    {
                        "date": row["day"].isoformat(),
                        "revenue": _money(row["revenue"]),
                        "orders": row["orders"] or 0,
                    }
                    for row in daily_revenue
                ],
            }
        )


class OwnerRestaurantFinancialSummaryView(APIView):
    permission_classes = [IsRestaurantOwner]

    def get(self, request, restaurant_id):
        restaurant = _get_managed_restaurant(request.user, restaurant_id)
        platform_fee_rate = Decimal(str(getattr(settings, "VENDOR_PLATFORM_FEE_RATE", "0.15")))
        completed_statuses = [Order.Status.DELIVERED, Order.Status.PICKED_UP]
        pending_statuses = [
            Order.Status.PLACED,
            Order.Status.CONFIRMED,
            Order.Status.PREPARING,
            Order.Status.OUT_FOR_DELIVERY,
        ]

        completed_orders = Order.objects.filter(restaurant=restaurant, status__in=completed_statuses)
        pending_orders = Order.objects.filter(restaurant=restaurant, status__in=pending_statuses)
        gross_completed = completed_orders.aggregate(total=Sum("total"))["total"] or Decimal("0.00")
        gross_pending = pending_orders.aggregate(total=Sum("total"))["total"] or Decimal("0.00")
        platform_fee_amount = gross_completed * platform_fee_rate
        payout_balance = gross_completed - platform_fee_amount
        pending_earnings = gross_pending * (Decimal("1.00") - platform_fee_rate)

        settlement_rows = list(
            SettlementReconEntry.objects.filter(order__restaurant=restaurant)
            .select_related("settlement", "order")
            .order_by("-created_at")[:10]
        )
        if settlement_rows:
            ledger = [
                {
                    "id": f"SETTLEMENT-{entry.settlement.provider_settlement_id}-{entry.entity_id}",
                    "date": entry.created_at.date().isoformat(),
                    "amount": _money(entry.credit or entry.amount),
                    "status": entry.settlement.status or "settled",
                    "reference": entry.settlement.utr or entry.settlement.provider_settlement_id,
                }
                for entry in settlement_rows
            ]
        else:
            ledger = [
                {
                    "id": f"ORDER-{order.id}",
                    "date": order.created_at.date().isoformat(),
                    "amount": _money(order.total * (Decimal("1.00") - platform_fee_rate)),
                    "status": "available_for_payout",
                    "reference": f"Order #{order.id}",
                }
                for order in completed_orders.order_by("-created_at")[:10]
            ]

        return Response(
            {
                "restaurant_id": restaurant.id,
                "restaurant_name": restaurant.name,
                "platform_fee_rate": _money(platform_fee_rate),
                "platform_fee_amount": _money(platform_fee_amount),
                "payout_balance": _money(payout_balance),
                "pending_earnings": _money(pending_earnings),
                "completed_orders_count": completed_orders.count(),
                "pending_orders_count": pending_orders.count(),
                "ledger": ledger,
            }
        )


class OwnerMenuItemListCreateView(generics.ListCreateAPIView):
    permission_classes = [IsRestaurantOwner]

    def get_queryset(self):
        return MenuItem.objects.filter(restaurant__owner=self.request.user, restaurant_id=self.kwargs["restaurant_id"])

    def get_serializer_class(self):
        if self.request.method == "POST":
            return MenuItemWriteSerializer
        return MenuItemSerializer

    def perform_create(self, serializer):
        restaurant = Restaurant.objects.filter(owner=self.request.user, pk=self.kwargs["restaurant_id"]).first()
        if not restaurant:
            raise PermissionDenied("You can only manage your own restaurants.")
        serializer.save(restaurant=restaurant)


class OwnerMenuItemDetailView(generics.RetrieveUpdateDestroyAPIView):
    permission_classes = [IsRestaurantOwner]
    serializer_class = MenuItemWriteSerializer

    def get_queryset(self):
        return MenuItem.objects.filter(restaurant__owner=self.request.user, restaurant_id=self.kwargs["restaurant_id"])


class OwnerOperatingHourListCreateView(generics.ListCreateAPIView):
    permission_classes = [IsRestaurantOwner]
    serializer_class = RestaurantOperatingHourSerializer

    def get_queryset(self):
        return RestaurantOperatingHour.objects.filter(
            restaurant__owner=self.request.user,
            restaurant_id=self.kwargs["restaurant_id"],
        )

    def perform_create(self, serializer):
        restaurant = Restaurant.objects.filter(owner=self.request.user, pk=self.kwargs["restaurant_id"]).first()
        if not restaurant:
            raise PermissionDenied("You can only manage your own restaurants.")
        serializer.save(restaurant=restaurant)


class OwnerOperatingHourDetailView(generics.RetrieveUpdateDestroyAPIView):
    permission_classes = [IsRestaurantOwner]
    serializer_class = RestaurantOperatingHourSerializer

    def get_queryset(self):
        return RestaurantOperatingHour.objects.filter(
            restaurant__owner=self.request.user,
            restaurant_id=self.kwargs["restaurant_id"],
        )


class OwnerDeliveryZoneListCreateView(generics.ListCreateAPIView):
    permission_classes = [IsRestaurantOwner]
    serializer_class = DeliveryZoneSerializer

    def get_queryset(self):
        return DeliveryZone.objects.filter(
            restaurant__owner=self.request.user,
            restaurant_id=self.kwargs["restaurant_id"],
        )

    def perform_create(self, serializer):
        restaurant = Restaurant.objects.filter(owner=self.request.user, pk=self.kwargs["restaurant_id"]).first()
        if not restaurant:
            raise PermissionDenied("You can only manage your own restaurants.")
        serializer.save(restaurant=restaurant)


class OwnerDeliveryZoneDetailView(generics.RetrieveUpdateDestroyAPIView):
    permission_classes = [IsRestaurantOwner]
    serializer_class = DeliveryZoneSerializer

    def get_queryset(self):
        return DeliveryZone.objects.filter(
            restaurant__owner=self.request.user,
            restaurant_id=self.kwargs["restaurant_id"],
        )
