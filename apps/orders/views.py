from django.db import transaction
from django.shortcuts import get_object_or_404
from rest_framework import generics, permissions, status
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.cart.models import Cart, CartItem
from apps.cart.serializers import CartSerializer
from apps.delivery.models import DeliveryPartnerProfile
from apps.notifications.utils import create_notification
from apps.payments.services import create_payment_refund_for_order
from gourme_go.realtime import publish_order_event

from .models import Order, OrderChatMessage
from .serializers import OrderChatMessageSerializer, OrderSerializer, OrderStatusUpdateSerializer


def _ensure_approved_restaurant_operator(user):
    if user.role == user.Role.ADMIN:
        return
    if user.role != user.Role.RESTAURANT_OWNER:
        raise PermissionDenied("Only restaurant operators can access this endpoint.")
    profile = getattr(user, "restaurant_owner_profile", None)
    if profile is None or profile.verification_status != profile.VerificationStatus.APPROVED:
        raise PermissionDenied("Your restaurant account is not approved by admin yet.")


def _cancel_assignment_for_order(order, *, partner_message, customer_message):
    assignment = getattr(order, "delivery_assignment", None)
    if assignment is None:
        return

    assignment.status = assignment.Status.CANCELLED
    assignment.save(update_fields=["status", "updated_at"])
    profile, _ = DeliveryPartnerProfile.objects.get_or_create(
        user=assignment.partner,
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
        recipient=assignment.partner,
        title="Delivery cancelled",
        message=partner_message,
        kind="delivery_update",
        order=order,
    )
    create_notification(
        recipient=order.user,
        title="Delivery update",
        message=customer_message,
        kind="delivery_update",
        order=order,
    )


def _get_chat_accessible_order(user, order_id):
    order = Order.objects.select_related("restaurant__owner", "user").filter(pk=order_id).first()
    if order is None:
        raise PermissionDenied("Order not found.")
    is_allowed = (
        user.role == user.Role.ADMIN
        or order.user_id == user.id
        or order.restaurant.owner_id == user.id
    )
    if not is_allowed:
        raise PermissionDenied("You are not allowed to access this order chat.")
    return order


class OrderListView(generics.ListAPIView):
    serializer_class = OrderSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        return Order.objects.filter(user=self.request.user).select_related(
            "restaurant",
            "payment",
            "delivery_assignment__partner__delivery_profile",
        ).prefetch_related(
            "items",
            "payment__refunds",
        )


class AdminOrderListView(generics.ListAPIView):
    """Admin endpoint to list all orders"""
    from rest_framework.permissions import IsAdminUser
    serializer_class = OrderSerializer
    permission_classes = [IsAdminUser]

    def get_queryset(self):
        return Order.objects.select_related(
            "restaurant",
            "user",
            "payment",
            "delivery_assignment__partner__delivery_profile",
        ).prefetch_related(
            "items",
        ).order_by('-created_at')


def _discard_order_by_admin(order):
    if order.status in {Order.Status.CANCELLED, Order.Status.DELIVERED}:
        return "", None

    refund_warning = ""
    refund = None
    with transaction.atomic():
        order.status = Order.Status.CANCELLED
        order.save(update_fields=["status", "updated_at"])

        _cancel_assignment_for_order(
            order,
            partner_message=f"Delivery assignment for order #{order.id} has been discarded by admin.",
            customer_message=f"Order #{order.id} has been discarded by GourmeGo support.",
        )

        create_notification(
            recipient=order.user,
            title="Order discarded",
            message=f"Order #{order.id} has been cancelled by GourmeGo support.",
            kind="order_update",
            order=order,
        )

        try:
            refund = create_payment_refund_for_order(order=order, reason="admin_discarded")
        except Exception as exc:  # noqa: BLE001
            refund_warning = f"Order was discarded, but refund creation failed: {exc}"

        if refund:
            create_notification(
                recipient=order.user,
                title="Refund initiated",
                message=f"Refund for discarded order #{order.id} is now {refund.status.replace('_', ' ')}.",
                kind="payment_update",
                order=order,
            )

    publish_order_event(
        order=order,
        event_type="order_discarded_by_admin",
        payload={"status": order.status},
    )
    return refund_warning, refund


class AdminOrderActionView(APIView):
    permission_classes = [permissions.IsAdminUser]

    allowed_actions = {"cancel", "delete"}

    def post(self, request, pk):
        order = get_object_or_404(
            Order.objects.select_related(
                "restaurant",
                "user",
                "payment",
                "delivery_assignment__partner__delivery_profile",
            ).prefetch_related("items"),
            pk=pk,
        )
        action = str(request.data.get("action", "")).strip().lower()

        if action not in self.allowed_actions:
            return Response(
                {"detail": "Choose a valid order action."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if action == "delete":
            try:
                order.delete()
            except Exception as exc:  # noqa: BLE001
                if order.status == Order.Status.DELIVERED:
                    return Response(
                        {"detail": f"This delivered order must stay in the audit trail and could not be deleted: {exc}"},
                        status=status.HTTP_409_CONFLICT,
                    )
                refund_warning, _ = _discard_order_by_admin(order)
                payload = OrderSerializer(order).data
                payload["detail"] = "This order has linked records, so it was discarded instead of permanently deleted."
                if refund_warning:
                    payload["warning"] = refund_warning
                return Response(payload, status=status.HTTP_200_OK)
            return Response(status=status.HTTP_204_NO_CONTENT)

        if order.status in {Order.Status.CANCELLED, Order.Status.DELIVERED}:
            return Response(
                {"detail": "This order cannot be discarded from its current status."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        refund_warning, _ = _discard_order_by_admin(order)
        payload = OrderSerializer(order).data
        if refund_warning:
            payload["warning"] = refund_warning
        return Response(payload, status=status.HTTP_200_OK)


class OrderDetailView(generics.RetrieveAPIView):
    serializer_class = OrderSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        return Order.objects.filter(user=self.request.user).select_related(
            "restaurant",
            "payment",
            "delivery_assignment__partner__delivery_profile",
        ).prefetch_related(
            "items",
            "payment__refunds",
        )


class RestaurantOrderListView(generics.ListAPIView):
    serializer_class = OrderSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        _ensure_approved_restaurant_operator(self.request.user)
        if self.request.user.role == self.request.user.Role.ADMIN:
            return Order.objects.filter(
                restaurant_id=self.kwargs["restaurant_id"],
            ).select_related(
                "restaurant",
                "payment",
                "delivery_assignment__partner__delivery_profile",
            ).prefetch_related("items", "payment__refunds")
        return Order.objects.filter(
            restaurant_id=self.kwargs["restaurant_id"],
            restaurant__owner=self.request.user,
        ).select_related(
            "restaurant",
            "payment",
            "delivery_assignment__partner__delivery_profile",
        ).prefetch_related("items", "payment__refunds")


class CustomerOrderCancelView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    @transaction.atomic
    def post(self, request, pk):
        order = Order.objects.filter(user=request.user, pk=pk).first()
        if not order:
            raise PermissionDenied("You can only cancel your own orders.")
        if order.status not in {Order.Status.PENDING_PAYMENT, Order.Status.PLACED}:
            raise ValidationError({"status": "This order can no longer be cancelled."})

        order.status = Order.Status.CANCELLED
        order.save(update_fields=["status", "updated_at"])

        _cancel_assignment_for_order(
            order,
            partner_message=f"Delivery assignment for order #{order.id} has been cancelled by customer.",
            customer_message=f"Order #{order.id} delivery assignment has been cancelled.",
        )

        create_notification(
            recipient=order.restaurant.owner,
            title="Order cancelled",
            message=f"Customer cancelled order #{order.id}.",
            kind="order_update",
            order=order,
        )

        try:
            refund = create_payment_refund_for_order(order=order, reason="customer_cancelled")
        except ValueError as exc:
            raise ValidationError({"refund": str(exc)}) from exc

        if refund is not None:
            create_notification(
                recipient=order.user,
                title="Refund initiated",
                message=f"Refund for order #{order.id} is now {refund.status.replace('_', ' ')}.",
                kind="payment_update",
                order=order,
            )
            create_notification(
                recipient=order.restaurant.owner,
                title="Refund initiated",
                message=f"Refund for cancelled order #{order.id} is now {refund.status.replace('_', ' ')}.",
                kind="payment_update",
                order=order,
            )

        order.refresh_from_db()
        publish_order_event(
            order=order,
            event_type="order_cancelled_by_customer",
            payload={"status": order.status},
        )
        return Response(OrderSerializer(order).data, status=status.HTTP_200_OK)


class RestaurantOrderStatusUpdateView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    allowed_transitions = {
        Order.Status.PLACED: {Order.Status.CONFIRMED, Order.Status.CANCELLED},
        Order.Status.CONFIRMED: {Order.Status.PREPARING, Order.Status.CANCELLED},
        Order.Status.PREPARING: {Order.Status.CANCELLED},
    }

    @transaction.atomic
    def post(self, request, pk):
        _ensure_approved_restaurant_operator(request.user)
        if request.user.role == request.user.Role.ADMIN:
            order = Order.objects.filter(pk=pk).first()
        else:
            order = Order.objects.filter(pk=pk, restaurant__owner=request.user).first()
        if not order:
            raise PermissionDenied("You can only manage orders for your own restaurants.")

        serializer = OrderStatusUpdateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        next_status = serializer.validated_data["status"]
        allowed = self.allowed_transitions.get(order.status, set())
        if next_status not in allowed:
            raise ValidationError({"status": f"Order cannot move from {order.status} to {next_status}."})

        order.status = next_status
        order.save(update_fields=["status", "updated_at"])

        create_notification(
            recipient=order.user,
            title="Order status updated",
            message=f"Your order #{order.id} is now {next_status.replace('_', ' ')}.",
            kind="order_update",
            order=order,
        )

        if next_status == Order.Status.CANCELLED:
            _cancel_assignment_for_order(
                order,
                partner_message=f"Delivery assignment for order #{order.id} has been cancelled by restaurant.",
                customer_message=f"Order #{order.id} has been cancelled by restaurant.",
            )
            try:
                refund = create_payment_refund_for_order(order=order, reason="restaurant_cancelled")
            except ValueError as exc:
                raise ValidationError({"refund": str(exc)}) from exc

            if refund is not None:
                create_notification(
                    recipient=order.user,
                    title="Refund initiated",
                    message=f"Refund for order #{order.id} is now {refund.status.replace('_', ' ')}.",
                    kind="payment_update",
                    order=order,
                )

        order.refresh_from_db()
        publish_order_event(
            order=order,
            event_type="order_status_updated_by_restaurant",
            payload={"status": order.status},
        )
        return Response(OrderSerializer(order).data, status=status.HTTP_200_OK)


class OrderChatMessageListCreateView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request, pk):
        order = _get_chat_accessible_order(request.user, pk)
        queryset = order.chat_messages.select_related("sender").all()
        return Response(OrderChatMessageSerializer(queryset, many=True).data, status=status.HTTP_200_OK)

    def post(self, request, pk):
        order = _get_chat_accessible_order(request.user, pk)
        if order.status not in {
            Order.Status.CONFIRMED,
            Order.Status.PREPARING,
            Order.Status.PICKED_UP,
            Order.Status.OUT_FOR_DELIVERY,
        }:
            raise ValidationError({"order": "Chat is only available for active in-progress orders."})

        serializer = OrderChatMessageSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        message = OrderChatMessage.objects.create(
            order=order,
            sender=request.user,
            message=serializer.validated_data["message"].strip(),
        )

        recipient = None
        if request.user.id == order.user_id:
            recipient = order.restaurant.owner
        elif request.user.id == order.restaurant.owner_id:
            recipient = order.user

        if recipient is not None:
            create_notification(
                recipient=recipient,
                title=f"New message for order #{order.id}",
                message=f"{request.user.get_full_name() or request.user.email}: {message.message[:120]}",
                kind="order_update",
                order=order,
            )

        publish_order_event(
            order=order,
            event_type="order_chat_message_created",
            payload={
                "message_id": message.id,
                "sender_id": request.user.id,
                "sender_role": request.user.role,
            },
        )

        return Response(OrderChatMessageSerializer(message).data, status=status.HTTP_201_CREATED)


class CustomerOrderReorderView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    @transaction.atomic
    def post(self, request, pk):
        order = Order.objects.filter(user=request.user, pk=pk).prefetch_related("items__menu_item__restaurant").first()
        if order is None:
            raise PermissionDenied("You can only reorder your own orders.")

        reorderable_items = [item for item in order.items.all() if item.menu_item and item.menu_item.is_available]
        if not reorderable_items:
            raise ValidationError({"order": "None of the items in this order are currently available to reorder."})

        cart, _ = Cart.objects.get_or_create(user=request.user)
        restaurant_id = reorderable_items[0].menu_item.restaurant_id
        existing_restaurant_ids = set(cart.items.values_list("menu_item__restaurant_id", flat=True))
        if existing_restaurant_ids and restaurant_id not in existing_restaurant_ids:
            cart.items.all().delete()

        for order_item in reorderable_items:
            cart_item, created = CartItem.objects.get_or_create(
                cart=cart,
                menu_item=order_item.menu_item,
                defaults={"quantity": order_item.quantity},
            )
            if not created:
                cart_item.quantity += order_item.quantity
                cart_item.save(update_fields=["quantity", "updated_at"])

        cart = Cart.objects.prefetch_related("items__menu_item__restaurant", "items__menu_item__category").get(pk=cart.pk)
        return Response(CartSerializer(cart).data, status=status.HTTP_200_OK)
