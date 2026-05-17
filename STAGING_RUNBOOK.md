# GourmeGo — Staging Deployment Runbook

> **Target:** Vercel (frontend) + Railway (backend API, Celery, PostgreSQL, Redis)
> **Status:** Staging-ready

---

## Architecture

```
┌─────────────┐     HTTPS      ┌──────────────────────────────┐
│   Vercel     │───────────────▶│   Railway                     │
│   Next.js    │  CORS/CSRF    │   ┌────────────────────────┐  │
│   Frontend   │◀──────────────│   │  Django (Gunicorn)     │  │
└─────────────┘                │   │  /healthz/ /readyz/    │  │
                               │   └────────────────────────┘  │
                               │   ┌────────────┐ ┌─────────┐  │
                               │   │ Celery     │ │ Celery  │  │
                               │   │ Worker     │ │ Beat    │  │
                               │   └────────────┘ └─────────┘  │
                               │   ┌────────────┐ ┌─────────┐  │
                               │   │ PostgreSQL │ │ Redis   │  │
                               │   └────────────┘ └─────────┘  │
                               └──────────────────────────────┘
                                              │
                                    ┌─────────┴────────┐
                                    │   Cloudinary      │
                                    │   (Media Files)   │
                                    └──────────────────┘
```

---

## 1. Railway Backend Setup

### 1.1 Create Railway Project

1. Go to [railway.app](https://railway.app) and create a new project
2. Connect your GitHub repository (point to the root `/` of the repo)
3. Railway will detect the `Dockerfile` and `railway.toml`

### 1.2 Add Plugins

Add these Railway plugins to your project:
- **PostgreSQL** → Railway auto-injects `DATABASE_URL`
- **Redis** → Railway auto-injects `REDIS_URL`

### 1.3 Set Environment Variables

In Railway Dashboard → Service → Variables, set:

```
DJANGO_SETTINGS_MODULE=gourme_go.settings.production
SECRET_KEY=<generate-a-strong-secret>
ALLOWED_HOSTS=<your-app>.railway.app
CORS_ALLOWED_ORIGINS=https://<your-vercel-app>.vercel.app
CSRF_TRUSTED_ORIGINS=https://<your-vercel-app>.vercel.app
BACKGROUND_JOBS_ENABLED=true
CELERY_TASK_ALWAYS_EAGER=false
CLOUDINARY_URL=cloudinary://<api-key>:<api-secret>@<cloud-name>
VENDOR_PLATFORM_FEE_RATE=0.15
RESEND_API_KEY=<your-resend-api-key>
DEFAULT_FROM_EMAIL=noreply@gourmego.com
SERVER_EMAIL=ops@gourmego.com
OPS_API_TOKEN=<your-ops-token>
RAZORPAY_KEY_ID=<your-razorpay-test-key>
RAZORPAY_KEY_SECRET=<your-razorpay-test-secret>
RAZORPAY_WEBHOOK_SECRET=<your-razorpay-webhook-secret>
RAZORPAY_CURRENCY=INR
NOTIFICATION_EMAIL_ENABLED=true
```

> **Note:** `DATABASE_URL`, `REDIS_URL`, and `PORT` are automatically set by Railway plugins. Do NOT set them manually.

### 1.4 Deploy Services

Railway deployment uses:
- **Web:** `Procfile` → `web` process (Gunicorn + migrate + collectstatic)
- **Worker:** Create a new service from the same repo, override start command:
  ```
  celery -A gourme_go worker -l info --concurrency=2 --max-memory-per-child=262144
  ```
- **Beat:** Create a new service from the same repo, override start command:
  ```
  celery -A gourme_go beat -l info
  ```

### 1.5 Post-Deploy Verification

```bash
# Health check
curl https://<your-app>.railway.app/healthz/

# Readiness check
curl https://<your-app>.railway.app/readyz/

# Seed smoke data for testing
railway run python manage.py seed_smoke_data
```

---

## 2. Vercel Frontend Setup

### 2.1 Connect Repository

1. Go to [vercel.com](https://vercel.com) and import the repository
2. Set **Root Directory** to `frontend`
3. Vercel auto-detects the Next.js framework from `vercel.json`

### 2.2 Set Environment Variables

In Vercel Dashboard → Settings → Environment Variables:

```
NEXT_PUBLIC_API_URL=https://<your-railway-app>.railway.app
```

### 2.3 Build Settings

- **Build Command:** `npm run build` (auto-detected)
- **Output Directory:** `.next` (auto-detected)
- **Install Command:** `npm ci` (auto-detected)

### 2.4 Deploy

Push to `main` branch → Vercel auto-deploys.

---

## 3. Post-Deployment Checklist

### 3.1 Infrastructure Verification

- [ ] Railway web service healthy (green indicator)
- [ ] Railway worker service running
- [ ] Railway beat service running
- [ ] PostgreSQL plugin connected
- [ ] Redis plugin connected
- [ ] Vercel deployment successful

### 3.2 Endpoint Smoke Tests

```bash
BASE=https://<your-railway-app>.railway.app

# Health checks
curl -s $BASE/healthz/ | python3 -m json.tool
curl -s $BASE/readyz/ | python3 -m json.tool

# Auth: Login
curl -s -X POST $BASE/api/auth/login/ \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@gourmego.test","password":"GourmeGo123!"}' | python3 -m json.tool

# Auth: Refresh (use refresh token from above)
curl -s -X POST $BASE/api/auth/token/refresh/ \
  -H "Content-Type: application/json" \
  -d '{"refresh":"<refresh-token>"}' | python3 -m json.tool

# Auth: Logout
curl -s -X POST $BASE/api/auth/logout/ \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer <access-token>" \
  -d '{"refresh":"<refresh-token>"}'

# Public restaurant list
curl -s $BASE/api/restaurants/ | python3 -m json.tool

# Ops metrics (requires OPS_API_TOKEN)
curl -s -H "Authorization: Token <ops-token>" $BASE/ops/metrics/ | python3 -m json.tool
```

### 3.3 Flow Verification

- [ ] **Customer:** Login → Browse restaurants → Add to cart → Checkout → View orders → Profile → Logout
- [ ] **Vendor:** Login → Dashboard → Orders → Analytics → Financials → Menu → Settings → Logout
- [ ] **Rider:** Login → Dashboard → Deliveries → Earnings → Profile → Support → Logout
- [ ] **Admin:** Login → Overview → Users → Restaurants → Orders → Settlements → System → Logout
- [ ] **Razorpay:** Create test payment → Verify payment → Webhook delivery
- [ ] **Settlement:** Settlement sync dry check (ops/metrics endpoint)

### 3.4 Worker/Beat Verification

Check Railway logs for these recurring tasks:
- `retry-failed-refunds` (every 15 min)
- `retry-notification-deliveries` (every 5 min)
- `sync-razorpay-settlements` (every 1 hour)

---

## 4. Seed Test Credentials

All smoke test users share the same password: `GourmeGo123!`

| Role | Email | Notes |
|------|-------|-------|
| Admin | `admin@gourmego.test` | Superuser with full platform access |
| Customer | `customer@gourmego.test` | Has address, cart, order history |
| Vendor | `vendor@gourmego.test` | Approved, with Smoke Kitchen restaurant + menu |
| Rider | `rider@gourmego.test` | Approved, with active delivery assignment |

Run seed: `python manage.py seed_smoke_data`

---

## 5. Known Limitations

- **WebSocket (Channels):** Railway supports WebSocket via Gunicorn with `--worker-class uvicorn.workers.UvicornWorker`. Currently using WSGI; realtime features require ASGI worker setup on Railway or a separate Daphne service.
- **Celery Beat:** Railway doesn't natively support `Procfile`-style multi-process. Each process type (web, worker, beat) needs its own Railway service pointed at the same repo with different start commands.
- **Media uploads:** All file uploads go to Cloudinary in production. Local filesystem uploads are dev-only.
- **Email delivery:** Requires valid Resend API key. Without it, email notifications will fail silently.
- **Razorpay webhooks:** Must configure your Railway public URL as the webhook endpoint in Razorpay Dashboard.

---

## 6. Rollback Procedure

### Frontend (Vercel)
```
# Vercel keeps all previous deployments
# Go to Vercel Dashboard → Deployments → Click on previous deployment → "Promote to Production"
```

### Backend (Railway)
```
# Railway auto-deploys from git. To rollback:
git revert HEAD
git push origin main

# Or use Railway CLI:
railway rollback
```

### Database Rollback
```bash
# Connect to Railway PostgreSQL
railway run python manage.py showmigrations

# Reverse specific migration
railway run python manage.py migrate <app_name> <previous_migration>
```

---

## 7. Release Checklist

Before each staging release:

- [ ] All backend tests pass: `python manage.py test --noinput`
- [ ] Frontend lint passes: `npm run lint`
- [ ] Frontend build passes: `npm run build`
- [ ] No secrets in committed code
- [ ] Environment variables updated in Railway/Vercel if needed
- [ ] Database migrations reviewed
- [ ] Seed data re-run if schema changed: `python manage.py seed_smoke_data`
- [ ] Post-deploy smoke tests pass (Section 3.2)
- [ ] All role flows verified (Section 3.3)

---

## 8. Monitoring

### Health Endpoints
- `GET /healthz/` — Basic liveness (always returns 200 if Django is up)
- `GET /readyz/` — Readiness (checks DB + Redis connectivity)

### Ops Endpoints (require OPS_API_TOKEN)
- `GET /ops/metrics/` — Platform-wide operational metrics
- `GET /ops/alerts/` — Active alerts (failed refunds, failed notifications, webhook failures)

### Railway Dashboard
- View logs: Railway Dashboard → Service → Logs
- View metrics: Railway Dashboard → Service → Metrics (CPU, Memory, Network)

### Vercel Dashboard
- Build logs: Vercel Dashboard → Deployments → Build Logs
- Analytics: Vercel Dashboard → Analytics (if enabled)
