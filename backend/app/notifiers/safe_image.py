import asyncio
import inspect
import logging
from contextlib import contextmanager
from contextvars import ContextVar
from urllib.parse import urlsplit

import httpx
from fastapi import HTTPException

from ..routers.image_proxy import fetch_image, image_target

logger = logging.getLogger(__name__)

TRANSIENT_STATUS_CODES = frozenset({429, 500, 502, 503, 504})
RETRY_DELAYS = (0.4, 1.0)
_download_cache = ContextVar("notification_cover_download_cache", default=None)


@contextmanager
def cover_cache_scope():
    cache = {}
    token = _download_cache.set(cache)
    try:
        yield cache
    finally:
        _download_cache.reset(token)


def _host(url):
    try:
        return urlsplit(url).hostname or "invalid"
    except (TypeError, ValueError):
        return "invalid"


def trusted_cover_url(url):
    if not isinstance(url, str) or not url:
        return None
    try:
        image_target(url)
    except HTTPException:
        logger.warning("Notification cover rejected: host=%s", _host(url))
        return None
    return url


def _transient(error):
    if isinstance(error, HTTPException):
        return error.status_code in TRANSIENT_STATUS_CODES
    return isinstance(error, (TimeoutError, httpx.TimeoutException, httpx.TransportError, OSError))


async def _wait(sleep_fn, delay):
    result = sleep_fn(delay)
    if inspect.isawaitable(result):
        await result


async def _download_once(url, sleep_fn):
    host = _host(url)
    total = len(RETRY_DELAYS) + 1
    detail = "error=UnknownError"
    for attempt in range(1, total + 1):
        try:
            target_host, referer = image_target(url)
            response = await fetch_image(url, target_host, referer)
            content = response.body
            content_type = response.headers.get("content-type", "image/jpeg").partition(";")[0].lower()
            if not content_type.startswith("image/"):
                raise ValueError("non-image content")
            return content, content_type
        except HTTPException as error:
            detail = f"status={error.status_code}"
            transient = _transient(error)
        except Exception as error:
            detail = f"error={type(error).__name__}"
            transient = _transient(error)
        if not transient:
            logger.warning("Notification cover download skipped: host=%s %s", host, detail)
            return None
        if attempt < total:
            logger.warning(
                "Notification cover download retrying: host=%s attempt=%s/%s %s",
                host, attempt, total, detail,
            )
            await _wait(sleep_fn, RETRY_DELAYS[attempt - 1])
    logger.warning("Notification cover download skipped: host=%s %s", host, detail)
    return None


async def download_image(url, sleep_fn=None):
    if not isinstance(url, str) or not url:
        return None
    sleeper = sleep_fn or asyncio.sleep
    cache = _download_cache.get()
    if cache is None:
        return await _download_once(url, sleeper)
    task = cache.get(url)
    if task is None:
        task = asyncio.create_task(_download_once(url, sleeper))
        cache[url] = task
    return await asyncio.shield(task)
