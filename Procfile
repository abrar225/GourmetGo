web: python manage.py collectstatic --noinput && python manage.py migrate --noinput && gunicorn gourme_go.wsgi:application --bind 0.0.0.0:$PORT --workers 2 --threads 2 --timeout 120
worker: celery -A gourme_go worker -l info --concurrency=2 --max-memory-per-child=262144
beat: celery -A gourme_go beat -l info
