"""
URL configuration for gourme_go project.

The `urlpatterns` list routes URLs to views. For more information please see:
    https://docs.djangoproject.com/en/5.0/topics/http/urls/
Examples:
Function views
    1. Add an import:  from my_app import views
    2. Add a URL to urlpatterns:  path('', views.home, name='home')
Class-based views
    1. Add an import:  from other_app.views import Home
    2. Add a URL to urlpatterns:  path('', Home.as_view(), name='home')
Including another URLconf
    1. Import the include() function: from django.urls import include, path
    2. Add a URL to urlpatterns:  path('blog/', include('blog.urls'))
"""
from django.conf import settings
from django.conf.urls.static import static
from django.contrib import admin
from django.urls import include, path
from django.views.decorators.cache import never_cache

from .api_docs import APIDocsView, APISchemaView
from .ops_views import HealthCheckView, OpsAlertsView, OpsMetricsView, ReadinessCheckView

urlpatterns = [
    path('admin/', admin.site.urls),
    path('healthz/', HealthCheckView.as_view(), name='healthz'),
    path('readyz/', ReadinessCheckView.as_view(), name='readyz'),
    path('ops/metrics/', never_cache(OpsMetricsView.as_view()), name='ops-metrics'),
    path('ops/alerts/', never_cache(OpsAlertsView.as_view()), name='ops-alerts'),
    path('api/schema/', never_cache(APISchemaView.as_view()), name='api-schema'),
    path('api/docs/', never_cache(APIDocsView.as_view()), name='api-docs'),
    path('api/auth/', include(('apps.accounts.urls', 'accounts'), namespace='accounts')),
    path('api/cart/', include(('apps.cart.urls', 'cart'), namespace='cart')),
    path('api/coupons/', include(('apps.coupons.urls', 'coupons'), namespace='coupons')),
    path('api/orders/', include(('apps.orders.urls', 'orders'), namespace='orders')),
    path('api/payments/', include(('apps.payments.urls', 'payments'), namespace='payments')),
    path('api/delivery/', include(('apps.delivery.urls', 'delivery'), namespace='delivery')),
    path('api/notifications/', include(('apps.notifications.urls', 'notifications'), namespace='notifications')),
    path('api/restaurants/', include(('apps.restaurants.urls', 'restaurants'), namespace='restaurants')),
    path('api/reviews/', include(('apps.reviews.urls', 'reviews'), namespace='reviews')),
]

if settings.DEBUG:
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
    urlpatterns += [
        path("__debug__/", include("debug_toolbar.urls")),
    ]
