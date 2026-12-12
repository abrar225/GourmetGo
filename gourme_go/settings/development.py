"""
GourmeGo Development Settings
SQLite database, DEBUG mode, local configuration
"""

import sys

from .base import *
from decouple import config

# SECURITY WARNING: keep the secret key used in production secret!
SECRET_KEY = config('SECRET_KEY', default='django-insecure-dev-key-change-in-production-12345')

# SECURITY WARNING: don't run with debug turned on in production!
DEBUG = True

ALLOWED_HOSTS = ['localhost', '127.0.0.1', '*']

# Database - SQLite for development
DATABASES = {
    'default': {
        'ENGINE': 'django.db.backends.sqlite3',
        'NAME': BASE_DIR / 'db.sqlite3',
    }
}

# ✅ PHASE 5 HARDENING: Persistent DB connections — reduces connection churn under load
CONN_MAX_AGE = 60

# Development serves source assets without a collectstatic manifest.
STATICFILES_STORAGE = 'django.contrib.staticfiles.storage.StaticFilesStorage'

# ────────────────────────────────────────────────────────────
# ✅ PHASE 2: Django Debug Toolbar — hardened, memory-safe
# Wrapped in try/except so it never breaks if package is absent.
# ────────────────────────────────────────────────────────────
IS_RUNNING_TESTS = "test" in sys.argv

try:
    import debug_toolbar  # noqa: F401

    if IS_RUNNING_TESTS:
        raise ImportError

    INSTALLED_APPS += ['debug_toolbar']
    # Step 2.2: DebugToolbarMiddleware must be LAST to avoid intercepting
    # every middleware's response before they complete — this matters
    # most for the AuditLogMiddleware and CORS middleware.
    MIDDLEWARE.append('debug_toolbar.middleware.DebugToolbarMiddleware')

    INTERNAL_IPS = ['127.0.0.1', '::1']

    # Step 2.1: Strict memory and path limits
    DEBUG_TOOLBAR_CONFIG = {
        # Only retain the last 10 requests in memory (default is 25)
        'RESULTS_CACHE_SIZE': 10,

        # Exclude high-frequency API paths from toolbar tracking entirely.
        # /api/auth/* and /api/cart/* are called on every page load and would
        # fill the cache immediately, causing unbounded memory growth.
        'SHOW_TOOLBAR_CALLBACK': lambda request: (
            request.META.get('REMOTE_ADDR') in ['127.0.0.1', '::1']
            and not request.path.startswith('/api/auth/')
            and not request.path.startswith('/api/cart/')
            and not request.path.startswith('/ws/')
            and not request.path.startswith('/health/')
            and not request.path.startswith('/healthz/')
            and not request.path.startswith('/readyz/')
        ),

        'IS_RUNNING_TESTS': IS_RUNNING_TESTS,
    }
except ImportError:
    # django-debug-toolbar is not installed — safe to skip in CI/production
    pass

# Email backend - all real email is sent via Resend SDK directly.
# Django's EMAIL_BACKEND is only used for admin error emails (mail_admins).
if IS_RUNNING_TESTS:
    CHANNEL_LAYERS = {"default": {"BACKEND": "channels.layers.InMemoryChannelLayer"}}
    EMAIL_BACKEND = 'django.core.mail.backends.locmem.EmailBackend'
else:
    EMAIL_BACKEND = 'django.core.mail.backends.console.EmailBackend'

# CORS - allow all for development
CORS_ALLOW_ALL_ORIGINS = True

# CSRF - relaxed for development
CSRF_TRUSTED_ORIGINS = [
    'http://localhost:8000',
    'http://127.0.0.1:8000',
]

# JWT Settings - less secure for development
SIMPLE_JWT['AUTH_COOKIE_SECURE'] = False
BACKGROUND_JOBS_ENABLED = config('BACKGROUND_JOBS_ENABLED', cast=bool, default=False)

# Cache - local memory for development
CACHES = {
    'default': {
        'BACKEND': 'django.core.cache.backends.locmem.LocMemCache',
    }
}

# Logging
LOGGING = {
    'version': 1,
    'disable_existing_loggers': False,
    'handlers': {
        'console': {
            'class': 'logging.StreamHandler',
        },
    },
    'root': {
        'handlers': ['console'],
        'level': 'DEBUG',
    },
    'loggers': {
        'django': {
            'handlers': ['console'],
            'level': 'INFO',
            'propagate': False,
        },
    },
}
