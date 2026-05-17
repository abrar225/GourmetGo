from django.urls import path
from rest_framework_simplejwt.views import TokenRefreshView

from .views import (
    AdminLoginView,
    AdminUserActionView,
    AddressDetailView,
    AddressListCreateView,
    AddressReverseGeocodeView,
    AdminUserDetailView,
    AdminUserListView,
    AdminUserReviewView,
    CustomerLoginView,
    CustomerRegisterView,
    DeliveryLoginView,
    DeliveryRegisterView,
    LoginView,
    ProfileView,
    RegisterView,
    ResendVerificationView,
    SupabaseSocialLoginView,
    VendorLoginView,
    VendorRegisterView,
    VerifyEmailView,
)

app_name = "accounts"

urlpatterns = [
    path("register/", RegisterView.as_view(), name="register"),
    path("register/customer/", CustomerRegisterView.as_view(), name="register-customer"),
    path("register/vendor/", VendorRegisterView.as_view(), name="register-vendor"),
    path("register/delivery/", DeliveryRegisterView.as_view(), name="register-delivery"),
    path("login/", LoginView.as_view(), name="login"),
    path("login/customer/", CustomerLoginView.as_view(), name="login-customer"),
    path("login/vendor/", VendorLoginView.as_view(), name="login-vendor"),
    path("login/delivery/", DeliveryLoginView.as_view(), name="login-delivery"),
    path("login/admin/", AdminLoginView.as_view(), name="login-admin"),
    path("refresh/", TokenRefreshView.as_view(), name="refresh"),
    path("me/", ProfileView.as_view(), name="me"),
    path("addresses/", AddressListCreateView.as_view(), name="address-list"),
    path("addresses/<int:pk>/", AddressDetailView.as_view(), name="address-detail"),
    path("addresses/reverse-geocode/", AddressReverseGeocodeView.as_view(), name="address-reverse-geocode"),
    path("verify-email/<str:token>/", VerifyEmailView.as_view(), name="verify-email"),
    path("resend-verification/", ResendVerificationView.as_view(), name="resend-verification"),
    path("social/supabase/", SupabaseSocialLoginView.as_view(), name="supabase-social-login"),
    # Admin endpoints
    path("users/", AdminUserListView.as_view(), name="admin-user-list"),
    path("users/<int:pk>/", AdminUserDetailView.as_view(), name="admin-user-detail"),
    path("users/<int:pk>/action/", AdminUserActionView.as_view(), name="admin-user-action"),
    path("users/<int:pk>/review/", AdminUserReviewView.as_view(), name="admin-user-review"),
]
