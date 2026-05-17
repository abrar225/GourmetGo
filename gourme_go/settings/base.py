"""
GourmeGo Base Settings
Shared settings for all environments
"""

from celery.schedules import crontab
from pathlib import Path
from datetime import timedelta
from decouple import config

# Build paths inside the project like this: BASE_DIR / 'subdir'.
BASE_DIR = Path(__file__).resolve().parent.parent.parent

# Application definition
INSTALLED_APPS = [
    # Django contrib apps
    'django.contrib.admin',
    'django.contrib.auth',
    'django.contrib.contenttypes',
    'django.contrib.sessions',
    'django.contrib.messages',
    'django.contrib.staticfiles',

    # Third-party apps
    'rest_framework',
    'rest_framework_simplejwt',
    'rest_framework_simplejwt.token_blacklist',
    'channels',
    'corsheaders',
    'django_celery_beat',
    'cloudinary',
    'cloudinary_storage',

    # Local apps
    'apps.accounts',
    'apps.restaurants',
    'apps.orders',
    'apps.cart',
    'apps.payments',
    'apps.delivery',
    'apps.notifications',
    'apps.coupons',
    'apps.analytics',
    'apps.reviews',
]

MIDDLEWARE = [
    'django.middleware.security.SecurityMiddleware',
    'corsheaders.middleware.CorsMiddleware',
    'whitenoise.middleware.WhiteNoiseMiddleware',
    'django.contrib.sessions.middleware.SessionMiddleware',
    'gourme_go.middleware.RequestIDMiddleware',
    'django.middleware.common.CommonMiddleware',
    'django.middleware.csrf.CsrfViewMiddleware',
    'django.contrib.auth.middleware.AuthenticationMiddleware',
    'gourme_go.middleware.AuditLogMiddleware',
    'django.contrib.messages.middleware.MessageMiddleware',
    'django.middleware.clickjacking.XFrameOptionsMiddleware',
]

ROOT_URLCONF = 'gourme_go.urls'

TEMPLATES = [
    {
        'BACKEND': 'django.template.backends.django.DjangoTemplates',
        'DIRS': [BASE_DIR / 'templates'],
        'APP_DIRS': True,
        'OPTIONS': {
            'context_processors': [
                'django.template.context_processors.debug',
                'django.template.context_processors.request',
                'django.contrib.auth.context_processors.auth',
                'django.contrib.messages.context_processors.messages',
            ],
        },
    },
]

WSGI_APPLICATION = 'gourme_go.wsgi.application'
ASGI_APPLICATION = 'gourme_go.asgi.application'

# Password validation
AUTH_PASSWORD_VALIDATORS = [
    {
        'NAME': 'django.contrib.auth.password_validation.UserAttributeSimilarityValidator',
    },
    {
        'NAME': 'django.contrib.auth.password_validation.MinimumLengthValidator',
    },
    {
        'NAME': 'django.contrib.auth.password_validation.CommonPasswordValidator',
    },
    {
        'NAME': 'django.contrib.auth.password_validation.NumericPasswordValidator',
    },
]

# Internationalization
LANGUAGE_CODE = 'en-us'
TIME_ZONE = 'Asia/Kolkata'
USE_I18N = True
USE_TZ = True

# Static files (CSS, JavaScript, Images)
STATIC_URL = 'static/'
STATIC_ROOT = BASE_DIR / 'staticfiles'
STATICFILES_DIRS = [BASE_DIR / 'static']

# Media files
MEDIA_URL = 'media/'
MEDIA_ROOT = BASE_DIR / 'media'

# Default primary key field type
DEFAULT_AUTO_FIELD = 'django.db.models.BigAutoField'

# Custom User Model
AUTH_USER_MODEL = 'accounts.User'

# Django REST Framework Configuration
REST_FRAMEWORK = {
    'DEFAULT_AUTHENTICATION_CLASSES': [
        'rest_framework_simplejwt.authentication.JWTAuthentication',
    ],
    'DEFAULT_PERMISSION_CLASSES': [
        'rest_framework.permissions.IsAuthenticated',
    ],
    'DEFAULT_SCHEMA_CLASS': 'rest_framework.schemas.openapi.AutoSchema',
    'EXCEPTION_HANDLER': 'gourme_go.exceptions.api_exception_handler',
    'DEFAULT_THROTTLE_CLASSES': [
        'rest_framework.throttling.AnonRateThrottle',
        'rest_framework.throttling.UserRateThrottle',
        'rest_framework.throttling.ScopedRateThrottle',
    ],
    'DEFAULT_THROTTLE_RATES': {
        'anon': '60/hour',
        'user': '600/hour',
        'register': '10/hour',
        'login': '20/hour',
        'payments': '60/hour',
        'refunds': '30/hour',
        'webhooks': '120/minute',
        'ops': '120/hour',
        'docs': '120/hour',
    },
    'DEFAULT_PAGINATION_CLASS': 'rest_framework.pagination.PageNumberPagination',
    'PAGE_SIZE': 12,
}

# JWT Settings
SIMPLE_JWT = {
    'ACCESS_TOKEN_LIFETIME': timedelta(minutes=15),
    'REFRESH_TOKEN_LIFETIME': timedelta(days=7),
    'ROTATE_REFRESH_TOKENS': True,
    'BLACKLIST_AFTER_ROTATION': True,
    'AUTH_HEADER_TYPES': ('Bearer',),
    'AUTH_COOKIE': 'access_token',
    'AUTH_COOKIE_REFRESH': 'refresh_token',
    'AUTH_COOKIE_HTTP_ONLY': True,
    'AUTH_COOKIE_SECURE': True,
    'AUTH_COOKIE_SAMESITE': 'Strict',
}

# Django Channels Configuration
CHANNEL_LAYERS = {
    'default': {
        'BACKEND': 'channels_redis.core.RedisChannelLayer',
        'CONFIG': {
            'hosts': [config('REDIS_URL', default='redis://localhost:6379')],
        },
    },
}

SESSION_COOKIE_HTTPONLY = True
CSRF_COOKIE_HTTPONLY = False
SESSION_COOKIE_SAMESITE = 'Lax'
CSRF_COOKIE_SAMESITE = 'Lax'
SECURE_REFERRER_POLICY = 'same-origin'
SECURE_CROSS_ORIGIN_OPENER_POLICY = 'same-origin'

# Celery Configuration
CELERY_BROKER_URL = config('REDIS_URL', default='redis://localhost:6379')
CELERY_RESULT_BACKEND = config('REDIS_URL', default='redis://localhost:6379')
CELERY_ACCEPT_CONTENT = ['json']
CELERY_TASK_SERIALIZER = 'json'
CELERY_RESULT_SERIALIZER = 'json'
CELERY_TIMEZONE = 'Asia/Kolkata'
CELERY_BEAT_SCHEDULER = 'django_celery_beat.schedulers:DatabaseScheduler'
CELERY_TASK_ALWAYS_EAGER = config('CELERY_TASK_ALWAYS_EAGER', cast=bool, default=False)
CELERY_TASK_EAGER_PROPAGATES = True
BACKGROUND_JOBS_ENABLED = config('BACKGROUND_JOBS_ENABLED', cast=bool, default=False)
CELERY_BEAT_SCHEDULE = {
    'retry-failed-refunds': {
        'task': 'apps.payments.tasks.retry_failed_refunds_task',
        'schedule': crontab(minute='*/15'),
    },
    'retry-notification-deliveries': {
        'task': 'apps.notifications.tasks.retry_failed_notification_deliveries_task',
        'schedule': crontab(minute='*/5'),
    },
    'sync-razorpay-settlements': {
        'task': 'apps.payments.tasks.sync_recent_settlements_task',
        'schedule': crontab(minute=0, hour='*/1'),
    },
}

# CORS Configuration
CORS_ALLOW_ALL_ORIGINS = False
CORS_ALLOWED_ORIGINS = [
    'http://localhost:8000',
    'http://127.0.0.1:8000',
]

# Razorpay Configuration
RAZORPAY_KEY_ID = config('RAZORPAY_KEY_ID', default='')
RAZORPAY_KEY_SECRET = config('RAZORPAY_KEY_SECRET', default='')
RAZORPAY_WEBHOOK_SECRET = config('RAZORPAY_WEBHOOK_SECRET', default='')
RAZORPAY_CURRENCY = config('RAZORPAY_CURRENCY', default='INR')

# Resend Configuration
RESEND_API_KEY = config('RESEND_API_KEY', default='')
DEFAULT_FROM_EMAIL = config('DEFAULT_FROM_EMAIL', default='noreply@gourmego.com')
API_BASE_URL = config('API_BASE_URL', default='')
FRONTEND_BASE_URL = config('FRONTEND_BASE_URL', default='http://localhost:3000')
SUPABASE_URL = config('SUPABASE_URL', default='')
SUPABASE_ANON_KEY = config('SUPABASE_ANON_KEY', default='')
OPS_API_TOKEN = config('OPS_API_TOKEN', default='')
OPS_FAILED_REFUND_ALERT_THRESHOLD = config('OPS_FAILED_REFUND_ALERT_THRESHOLD', cast=int, default=3)
OPS_FAILED_NOTIFICATION_ALERT_THRESHOLD = config(
    'OPS_FAILED_NOTIFICATION_ALERT_THRESHOLD',
    cast=int,
    default=10,
)
OPS_FAILED_WEBHOOK_ALERT_THRESHOLD = config('OPS_FAILED_WEBHOOK_ALERT_THRESHOLD', cast=int, default=5)
OPS_SETTLEMENT_SYNC_MAX_AGE_MINUTES = config('OPS_SETTLEMENT_SYNC_MAX_AGE_MINUTES', cast=int, default=180)
VENDOR_PLATFORM_FEE_RATE = config('VENDOR_PLATFORM_FEE_RATE', cast=float, default=0.15)

# TomTom Maps API Key
TOMTOM_API_KEY = config('TOMTOM_API_KEY', default='')

# Notification Delivery Configuration
NOTIFICATION_EMAIL_ENABLED = config('NOTIFICATION_EMAIL_ENABLED', cast=bool, default=False)
NOTIFICATION_SMS_ENABLED = config('NOTIFICATION_SMS_ENABLED', cast=bool, default=False)
NOTIFICATION_WHATSAPP_ENABLED = config('NOTIFICATION_WHATSAPP_ENABLED', cast=bool, default=False)
SMS_WEBHOOK_URL = config('SMS_WEBHOOK_URL', default='')
SMS_WEBHOOK_TOKEN = config('SMS_WEBHOOK_TOKEN', default='')
WHATSAPP_WEBHOOK_URL = config('WHATSAPP_WEBHOOK_URL', default='')
WHATSAPP_WEBHOOK_TOKEN = config('WHATSAPP_WEBHOOK_TOKEN', default='')

# Cloudinary Configuration (optional, for production)
CLOUDINARY_STORAGE = {
    'CLOUD_NAME': config('CLOUDINARY_CLOUD_NAME', default=''),
    'API_KEY': config('CLOUDINARY_API_KEY', default=''),
    'API_SECRET': config('CLOUDINARY_API_SECRET', default=''),
}
