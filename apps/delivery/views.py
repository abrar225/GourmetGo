from django.utils import timezone
from rest_framework import generics, permissions, status
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.response import Response
from rest_framework.views import APIView

from django.db.models import Avg, Count, Sum, F, FloatField, Q
from django.db.models.functions import Cast
from datetime import timedelta

from apps.notifications.utils import create_notification
from apps.orders.models import Order
from gourme_go.realtime import publish_order_event

from .eta import compute_assignment_tracking_metrics, distance_km as haversine_distance_km
from .models import (
    DeliveryAssignment,
    DeliveryPartnerProfile,
    DeliveryReview,
    DeliveryTrackingEvent,
    SupportTicket,
)
from .serializers import (
    DeliveryAssignmentSerializer,
    DeliveryLocationUpdateSerializer,
    DeliveryAssignmentStatusUpdateSerializer,
    DeliveryReviewSerializer,
    DeliveryTrackingEventSerializer,
    DeliveryAssignmentWriteSerializer,
    DeliveryPartnerProfileSerializer,
    SupportTicketSerializer,
)


class IsDeliveryPartner(permissions.BasePermission):
    def has_permission(self, request, view):
        if not request.user.is_authenticated:
            return False
        if request.user.role != request.user.Role.DELIVERY_PARTNER:
            return False
        profile = getattr(request.user, "delivery_profile", None)
        return (
            profile is not None
            and profile.verification_status == DeliveryPartnerProfile.VerificationStatus.APPROVED
        )


class IsRestaurantOperator(permissions.BasePermission):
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
            and profile.verification_status == profile.VerificationStatus.APPROVED
        )


def _annotate_assignment_metrics(assignment):
    metrics = compute_assignment_tracking_metrics(assignment)
    assignment._tracking_metrics = metrics
    for key, value in metrics.items():
        setattr(assignment, key, value)
    return assignment


def _log_tracking_event(
    assignment,
    *,
    event_type,
    message,
    latitude=None,
    longitude=None,
    location_text="",
):
    return DeliveryTrackingEvent.objects.create(
        assignment=assignment,
        event_type=event_type,
        message=message,
        latitude=latitude,
        longitude=longitude,
        location_text=location_text,
    )


def _get_accessible_assignment_for_tracking(request, pk):
    assignment = DeliveryAssignment.objects.filter(pk=pk).select_related(
        "order__restaurant",
        "order__delivery_address",
        "order__user",
        "partner",
        "partner__delivery_profile",
    ).first()
    if assignment is None:
        raise PermissionDenied("Tracking assignment not found.")

    order = assignment.order
    is_allowed = (
        request.user.role == request.user.Role.ADMIN
        or assignment.partner_id == request.user.id
        or order.user_id == request.user.id
        or order.restaurant.owner_id == request.user.id
    )
    if not is_allowed:
        raise PermissionDenied("You are not allowed to access this delivery tracking information.")
    return assignment


class DeliveryPartnerProfileView(generics.RetrieveUpdateAPIView):
    serializer_class = DeliveryPartnerProfileSerializer
    permission_classes = [IsDeliveryPartner]

    def get_object(self):
        profile, _ = DeliveryPartnerProfile.objects.get_or_create(
            user=self.request.user,
            defaults={
                "verification_status": DeliveryPartnerProfile.VerificationStatus.PENDING,
                "is_available": False,
                "current_status": DeliveryPartnerProfile.Status.OFFLINE,
            },
        )
        return profile


class AvailableDeliveryPartnerListView(generics.ListAPIView):
    serializer_class = DeliveryPartnerProfileSerializer
    permission_classes = [IsRestaurantOperator]

    def get_queryset(self):
        queryset = DeliveryPartnerProfile.objects.filter(
            is_available=True,
            verification_status=DeliveryPartnerProfile.VerificationStatus.APPROVED,
        ).select_related("user")
        order_id = self.request.query_params.get("order_id", "").strip()
        if not order_id:
            return queryset

        if self.request.user.role == self.request.user.Role.ADMIN:
            order = (
                Order.objects.filter(pk=order_id)
                .select_related("restaurant", "delivery_address")
                .first()
            )
        else:
            order = (
                Order.objects.filter(pk=order_id, restaurant__owner=self.request.user)
                .select_related("restaurant", "delivery_address")
                .first()
            )
        if not order:
            raise PermissionDenied("You can only view nearby partners for your own restaurant orders.")

        ref_lat = order.restaurant.latitude or getattr(order.delivery_address, "latitude", None)
        ref_lng = order.restaurant.longitude or getattr(order.delivery_address, "longitude", None)
        if ref_lat is None or ref_lng is None:
            return queryset

        radius_km_raw = self.request.query_params.get("radius_km", "").strip() or "15"
        try:
            radius_km = max(float(radius_km_raw), 0.5)
        except ValueError:
            radius_km = 15.0

        nearby = []
        for profile in queryset:
            if profile.latitude is None or profile.longitude is None:
                continue
            rider_distance = haversine_distance_km(
                float(ref_lat),
                float(ref_lng),
                float(profile.latitude),
                float(profile.longitude),
            )
            if rider_distance <= radius_km:
                profile.distance_km = rider_distance
                nearby.append(profile)

        nearby.sort(key=lambda profile: profile.distance_km)
        return nearby


class DeliveryAssignmentCreateView(APIView):
    permission_classes = [IsRestaurantOperator]

    def post(self, request, order_id):
        if request.user.role == request.user.Role.ADMIN:
            order = Order.objects.filter(pk=order_id).select_related("restaurant", "user").first()
        else:
            order = Order.objects.filter(pk=order_id, restaurant__owner=request.user).select_related("restaurant", "user").first()
        if not order:
            raise PermissionDenied("You can only assign deliveries for your own restaurant orders.")
        if order.status not in {Order.Status.CONFIRMED, Order.Status.PREPARING}:
            raise ValidationError({"order": "Only confirmed or preparing orders can be assigned."})
        existing_assignment = DeliveryAssignment.objects.filter(order=order).first()
        if existing_assignment:
            if existing_assignment.status == DeliveryAssignment.Status.CANCELLED:
                existing_assignment.delete()
            else:
                raise ValidationError({"order": "A delivery partner has already been assigned to this order."})

        serializer = DeliveryAssignmentWriteSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        partner = serializer.validated_data["partner"]
        profile, _ = DeliveryPartnerProfile.objects.get_or_create(
            user=partner,
            defaults={
                "verification_status": DeliveryPartnerProfile.VerificationStatus.PENDING,
                "is_available": False,
                "current_status": DeliveryPartnerProfile.Status.OFFLINE,
            },
        )
        if not profile.is_available:
            raise ValidationError({"partner_id": "This delivery partner is not currently available."})

        assignment = DeliveryAssignment.objects.create(
            order=order,
            partner=partner,
            notes=serializer.validated_data.get("notes", ""),
        )
        _log_tracking_event(
            assignment,
            event_type=DeliveryTrackingEvent.EventType.SYSTEM,
            message="Delivery assignment created and sent to rider.",
        )
        profile.is_available = False
        profile.current_status = DeliveryPartnerProfile.Status.BUSY
        profile.save(update_fields=["is_available", "current_status", "last_active_at"])

        create_notification(
            recipient=partner,
            title="New delivery assignment",
            message=f"Order #{order.id} from {order.restaurant.name} has been assigned to you.",
            kind="delivery_assignment",
            order=order,
        )
        create_notification(
            recipient=order.user,
            title="Delivery partner assigned",
            message=f"A delivery partner has been assigned to order #{order.id}.",
            kind="delivery_update",
            order=order,
        )

        _annotate_assignment_metrics(assignment)
        publish_order_event(
            order=order,
            event_type="delivery_assignment_created",
            payload={
                "assignment_id": assignment.id,
                "delivery_status": assignment.status,
            },
        )
        return Response(DeliveryAssignmentSerializer(assignment).data, status=status.HTTP_201_CREATED)


class DeliveryAssignmentAutoCreateView(APIView):
    permission_classes = [IsRestaurantOperator]

    def post(self, request, order_id):
        if request.user.role == request.user.Role.ADMIN:
            order = Order.objects.filter(pk=order_id).select_related("restaurant", "user", "delivery_address").first()
        else:
            order = Order.objects.filter(
                pk=order_id,
                restaurant__owner=request.user,
            ).select_related("restaurant", "user", "delivery_address").first()
        if not order:
            raise PermissionDenied("You can only assign deliveries for your own restaurant orders.")
        if order.status not in {Order.Status.CONFIRMED, Order.Status.PREPARING}:
            raise ValidationError({"order": "Only confirmed or preparing orders can be assigned."})
        existing_assignment = DeliveryAssignment.objects.filter(order=order).first()
        if existing_assignment:
            if existing_assignment.status == DeliveryAssignment.Status.CANCELLED:
                existing_assignment.delete()
            else:
                raise ValidationError({"order": "A delivery partner has already been assigned to this order."})

        candidates = list(
            DeliveryPartnerProfile.objects.filter(
                is_available=True,
                verification_status=DeliveryPartnerProfile.VerificationStatus.APPROVED,
            ).select_related("user")
        )
        if not candidates:
            raise ValidationError({"partner": "No available delivery partners found."})

        reference_lat = order.restaurant.latitude or getattr(order.delivery_address, "latitude", None)
        reference_lng = order.restaurant.longitude or getattr(order.delivery_address, "longitude", None)

        selected_profile = None
        if reference_lat is not None and reference_lng is not None:
            ranked = []
            for profile in candidates:
                if profile.latitude is None or profile.longitude is None:
                    continue
                ranked.append(
                    (
                        haversine_distance_km(
                            float(reference_lat),
                            float(reference_lng),
                            float(profile.latitude),
                            float(profile.longitude),
                        ),
                        profile,
                    )
                )
            if ranked:
                ranked.sort(key=lambda item: item[0])
                selected_profile = ranked[0][1]

        if selected_profile is None:
            selected_profile = candidates[0]

        assignment = DeliveryAssignment.objects.create(
            order=order,
            partner=selected_profile.user,
            notes="Auto-assigned to nearest available delivery partner.",
        )
        _log_tracking_event(
            assignment,
            event_type=DeliveryTrackingEvent.EventType.SYSTEM,
            message="Auto-assigned to nearest available delivery partner.",
        )
        selected_profile.is_available = False
        selected_profile.current_status = DeliveryPartnerProfile.Status.BUSY
        selected_profile.save(update_fields=["is_available", "current_status", "last_active_at"])

        create_notification(
            recipient=selected_profile.user,
            title="New delivery assignment",
            message=f"Order #{order.id} from {order.restaurant.name} has been assigned to you.",
            kind="delivery_assignment",
            order=order,
        )
        create_notification(
            recipient=order.user,
            title="Delivery partner assigned",
            message=f"A delivery partner has been assigned to order #{order.id}.",
            kind="delivery_update",
            order=order,
        )
        _annotate_assignment_metrics(assignment)
        publish_order_event(
            order=order,
            event_type="delivery_assignment_auto_created",
            payload={
                "assignment_id": assignment.id,
                "delivery_status": assignment.status,
            },
        )
        return Response(DeliveryAssignmentSerializer(assignment).data, status=status.HTTP_201_CREATED)


class DeliveryAssignmentListView(generics.ListAPIView):
    serializer_class = DeliveryAssignmentSerializer
    permission_classes = [IsDeliveryPartner]

    def get_queryset(self):
        assignments = list(
            DeliveryAssignment.objects.filter(partner=self.request.user).select_related(
                "order__restaurant",
                "order__delivery_address",
                "order__user",
                "partner",
                "partner__delivery_profile",
            )
        )
        for assignment in assignments:
            _annotate_assignment_metrics(assignment)
        return assignments


class DeliveryAssignmentStatusUpdateView(APIView):
    permission_classes = [IsDeliveryPartner]

    allowed_transitions = {
        DeliveryAssignment.Status.ASSIGNED: {
            DeliveryAssignment.Status.ACCEPTED,
            DeliveryAssignment.Status.PICKED_UP,
            DeliveryAssignment.Status.CANCELLED,
        },
        DeliveryAssignment.Status.ACCEPTED: {
            DeliveryAssignment.Status.PICKED_UP,
            DeliveryAssignment.Status.CANCELLED,
        },
        DeliveryAssignment.Status.PICKED_UP: {DeliveryAssignment.Status.DELIVERED},
    }

    def post(self, request, pk):
        assignment = DeliveryAssignment.objects.filter(pk=pk, partner=request.user).select_related(
            "order__restaurant",
            "order__delivery_address",
            "order__user",
            "partner",
            "partner__delivery_profile",
        ).first()
        if not assignment:
            raise PermissionDenied("You can only update your own delivery assignments.")

        serializer = DeliveryAssignmentStatusUpdateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        next_status = serializer.validated_data["status"]
        allowed = self.allowed_transitions.get(assignment.status, set())
        if next_status not in allowed:
            raise ValidationError({"status": f"Delivery cannot move from {assignment.status} to {next_status}."})

        assignment.status = next_status
        update_fields = ["status", "updated_at"]

        if next_status == DeliveryAssignment.Status.ACCEPTED:
            create_notification(
                recipient=assignment.order.restaurant.owner,
                title="Delivery assignment accepted",
                message=f"Delivery partner accepted order #{assignment.order.id}.",
                kind="delivery_update",
                order=assignment.order,
            )
            create_notification(
                recipient=assignment.order.user,
                title="Delivery partner accepted your order",
                message=f"Order #{assignment.order.id} is now accepted by your delivery partner.",
                kind="delivery_update",
                order=assignment.order,
            )
        elif next_status == DeliveryAssignment.Status.CANCELLED:
            profile, _ = DeliveryPartnerProfile.objects.get_or_create(
                user=request.user,
                defaults={
                    "verification_status": DeliveryPartnerProfile.VerificationStatus.APPROVED,
                    "is_available": True,
                    "current_status": DeliveryPartnerProfile.Status.AVAILABLE,
                },
            )
            profile.is_available = True
            profile.current_status = DeliveryPartnerProfile.Status.AVAILABLE
            profile.save(update_fields=["is_available", "current_status", "last_active_at"])
            assignment.order.status = Order.Status.PREPARING
            assignment.order.save(update_fields=["status", "updated_at"])
            create_notification(
                recipient=assignment.order.restaurant.owner,
                title="Delivery assignment rejected",
                message=f"Delivery partner rejected order #{assignment.order.id}. Reassign required.",
                kind="delivery_update",
                order=assignment.order,
            )
            create_notification(
                recipient=assignment.order.user,
                title="Delivery assignment update",
                message=f"Order #{assignment.order.id} is being reassigned to another delivery partner.",
                kind="delivery_update",
                order=assignment.order,
            )
        elif next_status == DeliveryAssignment.Status.PICKED_UP:
            assignment.picked_up_at = timezone.now()
            update_fields.append("picked_up_at")
            assignment.order.status = Order.Status.PICKED_UP
            assignment.order.save(update_fields=["status", "updated_at"])
            create_notification(
                recipient=assignment.order.user,
                title="Order picked up",
                message=f"Your order #{assignment.order.id} has been picked up and is on the way.",
                kind="delivery_update",
                order=assignment.order,
            )
        elif next_status == DeliveryAssignment.Status.DELIVERED:
            assignment.delivered_at = timezone.now()
            update_fields.append("delivered_at")
            assignment.order.status = Order.Status.DELIVERED
            assignment.order.save(update_fields=["status", "updated_at"])
            profile, _ = DeliveryPartnerProfile.objects.get_or_create(
                user=request.user,
                defaults={
                    "verification_status": DeliveryPartnerProfile.VerificationStatus.APPROVED,
                    "is_available": True,
                    "current_status": DeliveryPartnerProfile.Status.AVAILABLE,
                },
            )
            profile.is_available = True
            profile.current_status = DeliveryPartnerProfile.Status.AVAILABLE
            profile.save(update_fields=["is_available", "current_status", "last_active_at"])
            create_notification(
                recipient=assignment.order.user,
                title="Order delivered",
                message=f"Order #{assignment.order.id} has been delivered.",
                kind="delivery_update",
                order=assignment.order,
            )

        create_notification(
            recipient=assignment.order.restaurant.owner,
            title="Delivery status updated",
            message=f"Order #{assignment.order.id} is now {next_status}.",
            kind="delivery_update",
            order=assignment.order,
        )
        _log_tracking_event(
            assignment,
            event_type=DeliveryTrackingEvent.EventType.STATUS_UPDATE,
            message=f"Delivery status changed to {next_status.replace('_', ' ')}.",
            latitude=getattr(getattr(assignment.partner, "delivery_profile", None), "latitude", None),
            longitude=getattr(getattr(assignment.partner, "delivery_profile", None), "longitude", None),
            location_text=getattr(getattr(assignment.partner, "delivery_profile", None), "current_location", ""),
        )

        assignment.save(update_fields=update_fields)
        _annotate_assignment_metrics(assignment)
        publish_order_event(
            order=assignment.order,
            event_type="delivery_status_updated",
            payload={
                "assignment_id": assignment.id,
                "delivery_status": assignment.status,
                "order_status": assignment.order.status,
            },
        )
        return Response(DeliveryAssignmentSerializer(assignment).data, status=status.HTTP_200_OK)

    def patch(self, request, pk):
        return self.post(request, pk)


class DeliveryAssignmentLocationUpdateView(APIView):
    permission_classes = [IsDeliveryPartner]

    def post(self, request, pk):
        assignment = DeliveryAssignment.objects.filter(pk=pk, partner=request.user).select_related(
            "order__restaurant",
            "order__delivery_address",
            "order__user",
            "partner",
            "partner__delivery_profile",
        ).first()
        if not assignment:
            raise PermissionDenied("You can only send live location for your own delivery assignments.")
        if assignment.status in {DeliveryAssignment.Status.CANCELLED, DeliveryAssignment.Status.DELIVERED}:
            raise ValidationError({"status": "Live location is only supported for active deliveries."})

        serializer = DeliveryLocationUpdateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        payload = serializer.validated_data

        profile, _ = DeliveryPartnerProfile.objects.get_or_create(
            user=request.user,
            defaults={
                "verification_status": DeliveryPartnerProfile.VerificationStatus.APPROVED,
                "is_available": False,
                "current_status": DeliveryPartnerProfile.Status.BUSY,
            },
        )
        profile.latitude = payload["latitude"]
        profile.longitude = payload["longitude"]
        if "current_location" in payload:
            profile.current_location = payload.get("current_location", "")
        profile.save(update_fields=["latitude", "longitude", "current_location", "last_active_at"])

        _log_tracking_event(
            assignment,
            event_type=DeliveryTrackingEvent.EventType.LOCATION_PING,
            message="Rider location updated.",
            latitude=payload["latitude"],
            longitude=payload["longitude"],
            location_text=payload.get("current_location", ""),
        )

        _annotate_assignment_metrics(assignment)
        publish_order_event(
            order=assignment.order,
            event_type="delivery_location_updated",
            payload={
                "assignment_id": assignment.id,
                "delivery_status": assignment.status,
                "latitude": str(payload["latitude"]),
                "longitude": str(payload["longitude"]),
            },
        )
        return Response(DeliveryAssignmentSerializer(assignment).data, status=status.HTTP_200_OK)

    def patch(self, request, pk):
        return self.post(request, pk)


class DeliveryAssignmentTrackingView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request, pk):
        assignment = _get_accessible_assignment_for_tracking(request, pk)
        _annotate_assignment_metrics(assignment)

        timeline_qs = assignment.tracking_events.order_by("-recorded_at")[:50]
        timeline = list(reversed(list(timeline_qs)))

        order = assignment.order
        address = getattr(order, "delivery_address", None)
        profile = getattr(assignment.partner, "delivery_profile", None)

        return Response(
            {
                "assignment": DeliveryAssignmentSerializer(assignment).data,
                "timeline": DeliveryTrackingEventSerializer(timeline, many=True).data,
                "restaurant": {
                    "name": order.restaurant.name,
                    "latitude": order.restaurant.latitude,
                    "longitude": order.restaurant.longitude,
                },
                "destination": {
                    "label": order.delivery_address_text,
                    "latitude": getattr(address, "latitude", None),
                    "longitude": getattr(address, "longitude", None),
                },
                "rider": {
                    "name": assignment.partner.get_full_name() or assignment.partner.username or assignment.partner.email,
                    "latitude": getattr(profile, "latitude", None),
                    "longitude": getattr(profile, "longitude", None),
                    "current_location": getattr(profile, "current_location", ""),
                    "last_active_at": getattr(profile, "last_active_at", None),
                },
            },
            status=status.HTTP_200_OK,
        )


class RiderDashboardStatsView(APIView):
    permission_classes = [IsDeliveryPartner]

    def get(self, request):
        today = timezone.now().date()
        assignments = DeliveryAssignment.objects.filter(partner=request.user).select_related("order")
        
        delivered = assignments.filter(status=DeliveryAssignment.Status.DELIVERED)
        completed_count = delivered.count()
        today_delivered = delivered.filter(delivered_at__date=today)
        
        todays_earnings = sum(max(float(a.order.delivery_fee), 20.0) for a in today_delivered)
        total_earnings = sum(max(float(a.order.delivery_fee), 20.0) for a in delivered)
        
        active_seconds = sum(
            (a.delivered_at - a.picked_up_at).total_seconds() 
            for a in today_delivered if a.delivered_at and a.picked_up_at
        )
        active_hours = round(active_seconds / 3600.0, 1)

        avg_rating = DeliveryReview.objects.filter(partner=request.user).aggregate(avg=Avg("rating"))["avg"] or 0.0

        return Response({
            "todays_earnings": todays_earnings,
            "total_earnings": total_earnings,
            "completed_deliveries": completed_count,
            "active_time_hours": active_hours,
            "average_rating": round(avg_rating, 1)
        })


class RiderEarningsGraphView(APIView):
    permission_classes = [IsDeliveryPartner]

    def get(self, request):
        delivered = DeliveryAssignment.objects.filter(
            partner=request.user, 
            status=DeliveryAssignment.Status.DELIVERED,
            delivered_at__isnull=False
        ).select_related("order")
        
        earnings_by_date = {}
        for a in delivered:
            d = a.delivered_at.date().isoformat()
            fee = max(float(a.order.delivery_fee), 20.0)
            earnings_by_date[d] = earnings_by_date.get(d, 0) + fee
            
        data = [{"date": k, "amount": round(v, 2)} for k, v in sorted(earnings_by_date.items())]
        
        if not data:
            today = timezone.now().date()
            for i in range(6, -1, -1):
                data.append({"date": (today - timedelta(days=i)).isoformat(), "amount": 0})
                
        return Response(data)


class DeliveryReviewListView(generics.ListAPIView):
    serializer_class = DeliveryReviewSerializer
    permission_classes = [IsDeliveryPartner]

    def get_queryset(self):
        return DeliveryReview.objects.filter(partner=self.request.user).select_related("customer")


class SupportTicketListCreateView(generics.ListCreateAPIView):
    serializer_class = SupportTicketSerializer
    permission_classes = [IsDeliveryPartner]

    def get_queryset(self):
        return SupportTicket.objects.filter(user=self.request.user)
        
    def perform_create(self, serializer):
        serializer.save(user=self.request.user)

