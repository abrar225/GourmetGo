<img src=".github/project-cover.svg" width="100%" alt="GourmetGo · Track an order from restaurant menu to delivery.">

[Django apps](apps/) · [Frontend](frontend/) · [Staging](STAGING_RUNBOOK.md)

A food ordering application with a Django backend and a Next.js frontend. Follow an order through [restaurants](apps/restaurants/), [cart](apps/cart/), [orders](apps/orders/) and [delivery](apps/delivery/).

## Development

Review [.env.development.example](.env.development.example) and configure local services with development credentials. Use [requirements/dev.txt](requirements/dev.txt) for Python dependencies and install the frontend dependencies in [frontend](frontend/).

The [Makefile](Makefile) expects a Python environment in `.venv` or `venv`. Once dependencies and services are configured, use separate terminals for the following commands.

| Command | Process |
| --- | --- |
| `make dev` | Django server |
| `make frontend` | Next.js development server |
| `make worker` | Celery worker |

See the [staging runbook](STAGING_RUNBOOK.md) for deployment checks.
