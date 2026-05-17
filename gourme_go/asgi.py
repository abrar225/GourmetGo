"""
ASGI config for gourme_go project.

It exposes the ASGI callable as a module-level variable named ``application``.

For more information on this file, see
https://docs.djangoproject.com/en/5.0/howto/deployment/asgi/
"""

import os
from django.core.asgi import get_asgi_application
from channels.routing import ProtocolTypeRouter, URLRouter

os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'gourme_go.settings.development')

# Initialize Django ASGI application early to ensure the AppRegistry
# is populated before importing code that might import ORM models.
django_asgi_app = get_asgi_application()

# Import WebSocket routing after Django is initialized
from gourme_go.routing import websocket_urlpatterns

application = ProtocolTypeRouter({
    'http': django_asgi_app,
    # Each consumer authenticates via JWT token in the query-string or
    # Authorization header — no Django session auth needed here.
    'websocket': URLRouter(websocket_urlpatterns),
})