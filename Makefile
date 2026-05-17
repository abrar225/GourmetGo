# GourmeGo Development Makefile
# ─────────────────────────────────────────────────────────
# USAGE:
#   make dev          → Start Django backend (noreload, safe for profiling)
#   make dev-watch    → Start Django with file-watching, excluding heavy dirs
#   make worker       → Start Celery worker with 256MB memory cap
#   make frontend     → Start Next.js dev server
#   make all          → Start backend + frontend concurrently
#   make clean-fe     → Remove Next.js cache and build artifacts
# ─────────────────────────────────────────────────────────

SHELL := /bin/bash
VENV  := $(shell if [ -x .venv/bin/python ]; then echo .venv/bin; else echo venv/bin; fi)

.PHONY: dev dev-watch worker frontend all clean-fe migrate

# ─── Backend ───────────────────────────────────────────────

dev:
	@echo "▶ Starting Django (--noreload, safe for memory profiling)"
	$(VENV)/python manage.py runserver --noreload

dev-watch:
	@echo "▶ Starting Django with scoped file watcher (excludes node_modules, venv, graphify-out)"
	$(VENV)/watchmedo auto-restart \
		--patterns="*.py" \
		--ignore-patterns="*/node_modules/*;*/.venv/*;*/graphify-out/*;*/__pycache__/*;*/migrations/*;*/.next/*" \
		--recursive \
		-- $(VENV)/python manage.py runserver

migrate:
	$(VENV)/python manage.py migrate

# ─── Celery Worker ─────────────────────────────────────────
# --concurrency=2       → Max 2 parallel worker processes (prevents CPU thrash)
# --max-memory-per-child=262144 → Recycle worker after 256MB (prevents heap leak accumulation)
# -l info               → Info-level logging (not debug, avoids log-flood overhead)

worker:
	@echo "▶ Starting Celery worker (2 concurrent, 256MB/child limit)"
	$(VENV)/celery -A gourme_go worker \
		--concurrency=2 \
		--max-memory-per-child=262144 \
		-l info

# ─── Frontend ──────────────────────────────────────────────

frontend:
	@echo "▶ Starting Next.js dev server"
	cd frontend && npm run dev

# ─── Combined ──────────────────────────────────────────────
# Runs backend + frontend concurrently in the same terminal.
# Use Ctrl+C to stop both.

all:
	@echo "▶ Starting GourmeGo (backend + frontend)"
	$(MAKE) dev & $(MAKE) frontend & wait

# ─── Cleanup ───────────────────────────────────────────────
# Removes ~1.6 GB of Next.js build cache that accumulates over time
# and is a secondary memory pressure source during dev.

clean-fe:
	@echo "▶ Cleaning Next.js build artifacts"
	rm -rf frontend/.next
	rm -rf frontend/node_modules/.cache
	@echo "✓ Done. Run 'make frontend' to rebuild."
