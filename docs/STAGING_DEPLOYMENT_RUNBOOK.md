# GourmeGo Staging Deployment Runbook

## Targets

- Frontend: Vercel staging project.
- API: separate Django host running Gunicorn, Postgres, Redis, Celery worker, and Celery beat.
- Production media: Cloudinary only. Configure secrets through environment variables; do not commit real values.

## Required Frontend Environment

```bash
NEXT_PUBLIC_API_URL=https://api-staging.example.com/api
```

## Required API Environment

Use `.env.production.example` as the template. At minimum configure:

```bash
DJANGO_SETTINGS_MODULE=gourme_go.settings.production
SECRET_KEY=<long-random-secret>
ALLOWED_HOSTS=api-staging.example.com
CORS_ALLOWED_ORIGINS=https://gourmego-staging.vercel.app
CSRF_TRUSTED_ORIGINS=https://gourmego-staging.vercel.app
DATABASE_URL=postgres://...
REDIS_URL=redis://...
CLOUDINARY_URL=cloudinary://...
RAZORPAY_KEY_ID=rzp_test_...
RAZORPAY_KEY_SECRET=...
RAZORPAY_WEBHOOK_SECRET=...
RESEND_API_KEY=...
OPS_SHARED_SECRET=...
```

## Pre-Deploy Checks

```bash
venv/bin/python manage.py test --noinput
/usr/bin/env SECRET_KEY=<staging-secret> ALLOWED_HOSTS=<api-host> CORS_ALLOWED_ORIGINS=<vercel-origin> CSRF_TRUSTED_ORIGINS=<vercel-origin> REDIS_URL=<redis-url> CLOUDINARY_URL=<cloudinary-url> DJANGO_SETTINGS_MODULE=gourme_go.settings.production venv/bin/python manage.py check --deploy
cd frontend && npm run lint
cd frontend && npm run build
cd frontend && npm run test:e2e
cd frontend && npm run visual:smoke
```

Seed smoke data before E2E on local or staging:

```bash
venv/bin/python manage.py seed_smoke_data
```

Smoke users all use `GourmeGo123!`:

- `admin@gourmego.test`
- `customer@gourmego.test`
- `vendor@gourmego.test`
- `rider@gourmego.test`

## API Deploy Sequence

1. Install `requirements/prod.txt`.
2. Set all required environment variables.
3. Run migrations:

```bash
venv/bin/python manage.py migrate --noinput
```

4. Validate static/media settings:

```bash
venv/bin/python manage.py check --deploy
```

5. Start processes:

```bash
gunicorn gourme_go.wsgi:application
celery -A gourme_go worker -l info
celery -A gourme_go beat -l info
```

## Rollout Checks

- `GET /healthz/`
- `GET /readyz/` if enabled on the host.
- Auth login, refresh, logout for customer/vendor/rider/admin.
- Customer browse, cart, checkout/order creation.
- Vendor order management, analytics, financial summary.
- Rider assignment, delivery status update, earnings/profile/support navigation.
- Admin users, restaurants, orders, settlements, system pages.
- Razorpay test-mode order creation and verification.
- Razorpay webhook simulation with staging webhook secret.
- Settlement sync dry/staging check.
- Celery worker and beat process one known task.

## Rollback

- Frontend: promote the previous Vercel deployment.
- API: redeploy the previous image/release and restart Gunicorn, worker, and beat.
- Database: do not roll back schema blindly. Restore from staging backup only if the migration is confirmed destructive and the rollback runbook for that migration exists.

## Known Limits Before Production

- This runbook is staging-ready. Production still needs final backup policy, monitoring/alerting, incident ownership, and a tested production rollback plan.
- Real Cloudinary, Resend, Razorpay, Postgres, and Redis credentials must be supplied by the deployment platform.
