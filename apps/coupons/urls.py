from django.urls import path

from .views import ActiveCouponListView, CouponValidateView

app_name = "coupons"

urlpatterns = [
    path("", ActiveCouponListView.as_view(), name="list"),
    path("validate/", CouponValidateView.as_view(), name="validate"),
]
