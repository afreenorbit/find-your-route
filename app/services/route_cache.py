"""Cache configuration and in-process coordination for route guidance."""

import json
import logging
import os
from concurrent.futures import Future
from threading import Lock

import redis

logger = logging.getLogger(__name__)
CACHE_TTL = int(os.getenv("ROUTE_CACHE_TTL_SECONDS", "3600"))
client = redis.Redis(
    host=os.getenv("REDIS_HOST", "redis"),
    port=int(os.getenv("REDIS_PORT", "6379")),
    password=os.getenv("REDIS_PASSWORD"),
    decode_responses=True,
    socket_connect_timeout=0.25,
    socket_timeout=0.25,
    retry=redis.retry.Retry(redis.backoff.NoBackoff(), 0),
)


def get_cached(key: str) -> dict | None:
    try:
        payload = client.get(key)
        if payload is not None:
            data = json.loads(payload)
            if isinstance(data, dict) and {"provider", "response", "route_info"} <= data.keys():
                return data
    except (redis.RedisError, ValueError):
        logger.debug("route_cache_read_failed", exc_info=True)
    return None


def store_cached(key: str, value: dict) -> None:
    try:
        client.set(key, json.dumps(value), ex=CACHE_TTL)
    except redis.RedisError:
        logger.debug("route_cache_write_failed", exc_info=True)


class SingleFlight:
    """Share a Future for the same key while one thread produces its result."""

    def __init__(self):
        self.lock = Lock()
        self.pending: dict[str, Future] = {}

    def run(self, key, compute):
        with self.lock:
            future = self.pending.get(key)
            leader = future is None
            if leader:
                future = self.pending[key] = Future()
        if not leader:
            return future.result(), True
        try:
            result = compute()
            future.set_result(result)
            return result, False
        except BaseException as error:
            future.set_exception(error)
            raise
        finally:
            with self.lock:
                del self.pending[key]
