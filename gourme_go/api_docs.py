from django.http import JsonResponse
from django.views import View
from django.views.generic import TemplateView


class APISchemaView(View):
    http_method_names = ["get"]

    def get(self, request, *args, **kwargs):
        payload = {
            "name": "GourmeGo API",
            "version": "2.0.0",
            "authentication": {
                "type": "Bearer JWT",
                "login_endpoint": "/api/auth/login/",
                "refresh_endpoint": "/api/auth/refresh/",
            },
            "groups": [
                {
                    "name": "Authentication",
                    "base_path": "/api/auth/",
                    "endpoints": [
                        "/api/auth/register/",
                        "/api/auth/login/",
                        "/api/auth/refresh/",
                        "/api/auth/me/",
                        "/api/auth/addresses/",
                    ],
                },
                {
                    "name": "Marketplace",
                    "base_path": "/api/restaurants/",
                    "endpoints": [
                        "/api/restaurants/",
                        "/api/cart/",
                        "/api/orders/",
                        "/api/reviews/",
                        "/api/coupons/",
                    ],
                },
                {
                    "name": "Payments",
                    "base_path": "/api/payments/",
                    "endpoints": [
                        "/api/payments/orders/{order_id}/create/",
                        "/api/payments/orders/{order_id}/verify/",
                        "/api/payments/orders/{order_id}/refunds/",
                        "/api/payments/refunds/{refund_id}/retry/",
                        "/api/payments/webhooks/razorpay/",
                        "/api/payments/webhooks/events/",
                        "/api/payments/settlements/",
                        "/api/payments/settlements/sync/",
                    ],
                },
                {
                    "name": "Delivery And Notifications",
                    "base_path": "/api/",
                    "endpoints": [
                        "/api/delivery/",
                        "/api/notifications/",
                    ],
                },
            ],
            "rate_limits": {
                "register": "10/hour",
                "login": "20/hour",
                "payments": "60/hour",
                "refunds": "30/hour",
                "webhooks": "120/minute",
                "ops": "120/hour",
            },
        }
        return JsonResponse(payload)


class APIDocsView(TemplateView):
    template_name = "api_docs.html"
