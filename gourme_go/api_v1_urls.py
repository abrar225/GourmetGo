from django.urls import include, path


urlpatterns = [
    path('auth/', include(('apps.accounts.urls', 'accounts'), namespace='accounts')),
    path('cart/', include(('apps.cart.urls', 'cart'), namespace='cart')),
    path('coupons/', include(('apps.coupons.urls', 'coupons'), namespace='coupons')),
    path('orders/', include(('apps.orders.urls', 'orders'), namespace='orders')),
    path('payments/', include(('apps.payments.urls', 'payments'), namespace='payments')),
    path('delivery/', include(('apps.delivery.urls', 'delivery'), namespace='delivery')),
    path('notifications/', include(('apps.notifications.urls', 'notifications'), namespace='notifications')),
    path('restaurants/', include(('apps.restaurants.urls', 'restaurants'), namespace='restaurants')),
    path('reviews/', include(('apps.reviews.urls', 'reviews'), namespace='reviews')),
]
