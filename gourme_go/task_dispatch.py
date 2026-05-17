import logging

from django.conf import settings

logger = logging.getLogger(__name__)


def dispatch_task(task, *args, fallback=None, **kwargs):
    if not settings.BACKGROUND_JOBS_ENABLED:
        if fallback is not None:
            return fallback(*args, **kwargs)
        return task.apply(args=args, kwargs=kwargs)

    try:
        return task.delay(*args, **kwargs)
    except Exception as exc:  # noqa: BLE001
        logger.warning("Async task dispatch failed for %s: %s", task.name, exc)
        if fallback is not None:
            return fallback(*args, **kwargs)
        return task.apply(args=args, kwargs=kwargs)
