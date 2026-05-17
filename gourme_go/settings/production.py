"""
GourmeGo Production Settings
PostgreSQL database, secure configuration, production-ready settings
"""

import json
from django.core.exceptions import ImproperlyConfigured

from decouple import config

from .base import *

try:
    import dj_database_url
except ImportError:  # pragma: no cover - exercised in deployed environments
    dj_database_url = None

# SECURITY WARNING: keep the secret key used in production secret!
SECRET_KEY = config('SECRET_KEY')

# SECURITY WARNING: don't run with debug turned on in production!
DEBUG = False

ALLOWED_HOSTS = config('ALLOWED_HOSTS', default='').split(',')

# Database - PostgreSQL for production
DATABASES = {
    'default': {
        'ENGINE': 'django.db.backends.postgresql',
        'NAME': config('DB_NAME', default='gourmego'),
        'USER': config('DB_USER', default='postgres'),
        'PASSWORD': config('DB_PASSWORD', default=''),
        'HOST': config('DB_HOST', default='localhost'),
        'PORT': config('DB_PORT', default='5432'),
    }
}

# If DATABASE_URL is provided, use it (Railway/Render style)
_database_url = config('DATABASE_URL', default='')
if _database_url:
    if dj_database_url is None:
        raise ImproperlyConfigured("Install dj-database-url to use DATABASE_URL in production settings.")
    DATABASES['default'] = dj_database_url.config(default=_database_url)

DATABASES['default']['CONN_MAX_AGE'] = config('DB_CONN_MAX_AGE', cast=int, default=60)

cloudinary_url = config('CLOUDINARY_URL', default='')
cloudinary_cloud_name = config('CLOUDINARY_CLOUD_NAME', default='')
cloudinary_api_key = config('CLOUDINARY_API_KEY', default='')
cloudinary_api_secret = config('CLOUDINARY_API_SECRET', default='')
if not cloudinary_url and not (cloudinary_cloud_name and cloudinary_api_key and cloudinary_api_secret):
    raise ImproperlyConfigured(
        "Production media storage requires CLOUDINARY_URL or CLOUDINARY_CLOUD_NAME, "
        "CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET."
    )

CLOUDINARY_STORAGE = {
    'CLOUD_NAME': cloudinary_cloud_name,
    'API_KEY': cloudinary_api_key,
    'API_SECRET': cloudinary_api_secret,
}

STORAGES = {
    'default': {
        'BACKEND': 'cloudinary_storage.storage.MediaCloudinaryStorage',
    },
    'staticfiles': {
        'BACKEND': 'whitenoise.storage.CompressedManifestStaticFilesStorage',
    },
}

# Security settings
SECURE_CONTENT_TYPE_NOSNIFF = True
X_FRAME_OPTIONS = 'DENY'
SECURE_SSL_REDIRECT = True
SESSION_COOKIE_SECURE = True
CSRF_COOKIE_SECURE = True
CSRF_COOKIE_HTTPONLY = True
SECURE_HSTS_SECONDS = config('SECURE_HSTS_SECONDS', cast=int, default=31536000)
SECURE_HSTS_INCLUDE_SUBDOMAINS = True
SECURE_HSTS_PRELOAD = True
SECURE_PROXY_SSL_HEADER = ('HTTP_X_FORWARDED_PROTO', 'https')
SECURE_REDIRECT_EXEMPT = [r'^healthz/?$', r'^readyz/?$']
SECURE_REFERRER_POLICY = 'strict-origin-when-cross-origin'
SECURE_CROSS_ORIGIN_OPENER_POLICY = 'same-origin'
BACKGROUND_JOBS_ENABLED = config('BACKGROUND_JOBS_ENABLED', cast=bool, default=True)

# CORS - restrict to production domains
CORS_ALLOWED_ORIGINS = [origin for origin in config('CORS_ALLOWED_ORIGINS', default='').split(',') if origin]

# CSRF trusted origins
CSRF_TRUSTED_ORIGINS = [origin for origin in config('CSRF_TRUSTED_ORIGINS', default='').split(',') if origin]

# Email backend - all real email is sent via Resend SDK directly.
# Django's EMAIL_BACKEND is only used for admin error emails (mail_admins).
EMAIL_BACKEND = 'django.core.mail.backends.console.EmailBackend'
RESEND_API_KEY = config('RESEND_API_KEY', default='')
DEFAULT_FROM_EMAIL = config('DEFAULT_FROM_EMAIL', default='noreply@gourmego.com')
SERVER_EMAIL = config('SERVER_EMAIL', default=DEFAULT_FROM_EMAIL)

# Cache - Redis for production
CACHES = {
    'default': {
        'BACKEND': 'django.core.cache.backends.redis.RedisCache',
        'LOCATION': config('REDIS_URL'),
    }
}

ADMINS = []
admins_raw = config('ADMINS_JSON', default='[]')
try:
    for item in json.loads(admins_raw):
        if isinstance(item, list) and len(item) == 2:
            ADMINS.append((item[0], item[1]))
except json.JSONDecodeError:
    ADMINS = []

# Logging
LOGGING = {
    'version': 1,
    'disable_existing_loggers': False,
    'filters': {
        'request_id': {
            '()': 'gourme_go.logging.RequestIDLogFilter',
        },
    },
    'formatters': {
        'verbose': {
            'format': '{levelname} {asctime} {module} {process:d} {thread:d} request_id={request_id} {message}',
            'style': '{',
        },
    },
    'handlers': {
        'console': {
            'class': 'logging.StreamHandler',
            'formatter': 'verbose',
            'filters': ['request_id'],
        },
        'mail_admins': {
            'class': 'django.utils.log.AdminEmailHandler',
            'level': 'ERROR',
            'include_html': False,
        },
    },
    'root': {
        'handlers': ['console', 'mail_admins'],
        'level': 'INFO',
    },
    'loggers': {
        'django': {
            'handlers': ['console', 'mail_admins'],
            'level': 'ERROR',
            'propagate': False,
        },
    },
}

# Railway.app injects PORT; used by Gunicorn --bind 0.0.0.0:$PORT
RAILWAY_PORT = config('PORT', default='8000')
