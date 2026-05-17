from rest_framework.throttling import SimpleRateThrottle


class BaseIdentThrottle(SimpleRateThrottle):
    scope = "default"
    THROTTLE_RATE = None

    def get_cache_key(self, request, view):
        ident = self.get_ident(request)
        return self.cache_format % {"scope": self.scope, "ident": ident}

    def get_rate(self):
        return self.THROTTLE_RATE


class RegisterThrottle(BaseIdentThrottle):
    scope = "register"
    THROTTLE_RATE = "10/hour"


class LoginThrottle(BaseIdentThrottle):
    scope = "login"
    THROTTLE_RATE = "20/hour"


class PaymentThrottle(BaseIdentThrottle):
    scope = "payments"
    THROTTLE_RATE = "60/hour"


class RefundThrottle(BaseIdentThrottle):
    scope = "refunds"
    THROTTLE_RATE = "30/hour"


class WebhookThrottle(BaseIdentThrottle):
    scope = "webhooks"
    THROTTLE_RATE = "120/minute"


class OpsThrottle(BaseIdentThrottle):
    scope = "ops"
    THROTTLE_RATE = "120/hour"
