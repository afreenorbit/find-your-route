"""Closed-loop multipart load against FastAPI with controlled provider delays.

Pass --target to run the same driver against an exported baseline checkout.
"""

import argparse
import asyncio
import json
import logging
import os
import platform
import random
import socket
import statistics
import sys
from collections import Counter
from contextlib import contextmanager
from pathlib import Path
from tempfile import TemporaryDirectory
from threading import Lock, Thread
from time import perf_counter, sleep

import httpx
import redis
import uvicorn

STATIONS = ("Indiranagar", "Trinity", "Cubbon Park", "Vidhana Soudha", "Kengeri", "Hoodi")
ROUTES = [(start, end) for start in STATIONS for end in STATIONS if end != start]
HOT = ROUTES[0]


def percentile(samples, fraction):
    ordered = sorted(samples)
    index = (len(ordered) - 1) * fraction
    low = int(index)
    high = min(low + 1, len(ordered) - 1)
    return ordered[low] + (ordered[high] - ordered[low]) * (index - low)


def ticket(pair, actual_ocr):
    if not actual_ocr:
        return f"Source: {pair[0]}\nDestination: {pair[1]}".encode()
    from io import BytesIO
    from PIL import Image, ImageDraw, ImageFont

    image = Image.new("RGB", (760, 180), "white")
    font = ImageFont.load_default(size=34)
    draw = ImageDraw.Draw(image)
    draw.text((24, 25), f"Source: {pair[0]}", fill="black", font=font)
    draw.text((24, 93), f"Destination: {pair[1]}", fill="black", font=font)
    buffer = BytesIO()
    image.save(buffer, format="PNG")
    return buffer.getvalue()


class Uncoalesced:
    def run(self, key, compute):
        return compute(), False


@contextmanager
def serve(app, *, port=0, **uvicorn_options):
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as listener:
        listener.bind(("127.0.0.1", port))
        port = listener.getsockname()[1]
        server = uvicorn.Server(uvicorn.Config(
            app, log_level="warning", access_log=False, **uvicorn_options
        ))
        thread = Thread(target=server.run, kwargs={"sockets": [listener]}, daemon=True)
        thread.start()
        try:
            deadline = perf_counter() + 5
            while not server.started:
                if not thread.is_alive() or perf_counter() >= deadline:
                    raise RuntimeError("Benchmark HTTP server failed to start")
                sleep(0.01)
            scheme = "https" if uvicorn_options.get("ssl_certfile") else "http"
            yield f"{scheme}://127.0.0.1:{port}"
        finally:
            server.should_exit = True
            thread.join(timeout=5)


async def workload(base_url, routes, concurrency):
    latencies = []
    outcomes = Counter()
    providers = Counter()
    failures = Counter()
    ocr_times = []
    items = iter(routes)
    started = perf_counter()
    async with httpx.AsyncClient(base_url=base_url, trust_env=False, timeout=180) as client:
        async def worker():
            for pair, payload in items:
                request_started = perf_counter()
                result = await client.post(
                    "/route/image", files={"file": ("synthetic-ticket.png", payload, "image/png")}
                )
                latencies.append((perf_counter() - request_started) * 1000)
                body = result.json()
                if result.status_code != 200 or "error" in body:
                    failures[str(result.status_code) + " " + str(body.get("error", ""))] += 1
                    continue
                source, destination = (item.lower() for item in pair)
                if (body["source"], body["destination"]) != (source, destination):
                    failures["incorrect_stations"] += 1
                    continue
                metrics = body["metrics"]
                outcomes[metrics.get("cache_status", "hit" if body["cache_hit"] else "miss")] += 1
                providers[body["provider"]] += 1
                ocr_times.append(metrics["ocr_time_sec"] * 1000)

        await asyncio.gather(*(worker() for _ in range(concurrency)))

    elapsed = perf_counter() - started
    return {
        "requests": len(routes),
        "concurrency": concurrency,
        "duration_sec": elapsed,
        "requests_per_sec": len(routes) / elapsed,
        "latency_ms": {f"p{p}": percentile(latencies, p / 100) for p in (50, 95, 99)},
        "reported_ocr_ms_p50": statistics.median(ocr_times) if ocr_times else None,
        "cache_outcomes": dict(outcomes),
        "provider_outcomes": dict(providers),
        "failures": dict(failures),
    }


def run(args, cache, directory):
    sys.path.insert(0, str(args.target))
    os.chdir(args.target)
    # Prevent live API calls, including if a local dotenv is present.
    os.environ["OPENROUTER_API_KEY"] = ""
    calls = Counter()
    mode = "ok"
    ocr = None
    if args.actual_ocr:
        import easyocr
        import torch

        torch.set_num_threads(2)
        ocr = easyocr.Reader(["en"], gpu=False, download_enabled=False, verbose=False)

    def extract(path):
        if ocr is not None:
            return "\n".join(ocr.readtext(path, detail=0))
        sleep(args.ocr_ms / 1000)
        return Path(path).read_text(encoding="utf-8")

    if args.variant == "baseline":
        # The baseline constructs its OCR and Ollama clients at import time.
        # Stub those constructors so setup is free and the run is isolated.
        from types import ModuleType
        from unittest.mock import patch

        easyocr_stub = ModuleType("easyocr")
        easyocr_stub.Reader = lambda *a, **kw: None
        ollama_stub = ModuleType("langchain_ollama")
        ollama_stub.OllamaLLM = lambda **kw: None
        with patch.dict(sys.modules, {"easyocr": easyocr_stub, "langchain_ollama": ollama_stub}):
            from app.main import app
            from app.routes import analyze
            from app.services import fallback_service as service
        analyze.UPLOAD_DIR = directory
        service._redis_client = cache
    else:
        from app.main import app
        from app.services import fallback_service as service, route_cache

        route_cache.client = cache
        if args.variant == "no-coalescing":
            service.FLIGHTS = Uncoalesced()

    call_lock = Lock()

    def provider(name, available):
        with call_lock:
            calls[name] += 1
        sleep(args.provider_ms / 1000)
        value = "Controlled test guidance" if available else None
        if args.variant == "baseline":
            return {"success": available, "provider": name, "response": value}
        return value

    if args.actual_ocr and args.variant != "baseline":
        service.ocr_reader = lambda: ocr
    else:
        service.extract_text_from_image = extract
    service.generate_openrouter_response = lambda prompt: provider("openrouter", mode == "ok")
    service.generate_local_response = lambda prompt: provider("ollama", mode != "outage")

    rng = random.Random(20261221)
    payloads = {pair: ticket(pair, args.actual_ocr) for pair in ROUTES}
    requests = args.requests
    scenarios = [
        ("warm", [HOT] * requests, "ok", True),
        ("mixed_80_20", [HOT if rng.random() < 0.8 else rng.choice(ROUTES[1:])
                         for _ in range(requests)], "ok", False),
        ("same_key_cold_burst", [HOT] * args.concurrency, "ok", False),
        ("cloud_outage", [HOT] * args.concurrency, "cloud_down", False),
        ("both_providers_down", [HOT] * args.concurrency, "outage", False),
        ("first_request_after_recovery", [HOT], "ok", None),
    ]
    if args.actual_ocr:
        scenarios = [scenarios[0], scenarios[2]]

    # Use run-specific Redis keys and isolated fake Redis servers by default.
    # For a real Redis run, use a dedicated database and prefix all commands.
    results = {}
    with serve(app) as base_url:
        for name, pairs, new_mode, warm in scenarios:
            mode = new_mode
            if warm is not None:
                cache.advance_namespace()
            if warm:
                priming = asyncio.run(workload(base_url, [(HOT, payloads[HOT])], 1))
                if priming["failures"]:
                    raise RuntimeError(f"Could not prime warm route: {priming['failures']}")
            calls.clear()
            result = asyncio.run(workload(
                base_url, [(pair, payloads[pair]) for pair in pairs], min(len(pairs), args.concurrency)
            ))
            result["provider_calls"] = dict(calls)
            results[name] = result
            print(name, json.dumps(result), flush=True)
    return results


class NamespacedCache:
    def __init__(self, client):
        from uuid import uuid4
        self.client = client
        self.run_id = uuid4().hex
        self.scenario = 0
        self.written = set()
        self.lock = Lock()

    def advance_namespace(self):
        self.scenario += 1

    def key(self, key):
        return f"route-bench:{self.run_id}:{self.scenario}:{key}"

    def get(self, key):
        return self.client.get(self.key(key))

    def set(self, key, value, **kwargs):
        full_key = self.key(key)
        with self.lock:
            self.written.add(full_key)
        kwargs.setdefault("ex", 3600)
        return self.client.set(full_key, value, **kwargs)

    def dbsize(self):
        return self.client.dbsize()

    def cleanup(self):
        if self.written:
            self.client.delete(*self.written)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--target", type=Path, default=Path(__file__).resolve().parents[1])
    parser.add_argument("--variant", choices=("baseline", "improved", "no-coalescing"),
                        default="improved")
    parser.add_argument("--requests", type=int, default=240)
    parser.add_argument("--concurrency", type=int, default=20)
    parser.add_argument("--trials", type=int, default=3)
    parser.add_argument("--provider-ms", type=float, default=120)
    parser.add_argument("--ocr-ms", type=float, default=8)
    parser.add_argument("--actual-ocr", action="store_true")
    parser.add_argument("--redis-url", help="Use a local dedicated Redis database instead of a fake server.")
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    if min(args.requests, args.trials, args.concurrency) < 1:
        parser.error("request, trial and concurrency counts must be positive")
    if min(args.provider_ms, args.ocr_ms) < 0:
        parser.error("delays must be nonnegative")
    args.target = args.target.resolve()
    args.output = args.output.resolve()
    logging.basicConfig(level=logging.WARNING)
    server = None
    if args.redis_url:
        client = redis.Redis.from_url(args.redis_url, decode_responses=True)
    else:
        from fakeredis import TcpFakeServer

        server = TcpFakeServer(("127.0.0.1", 0), server_type="redis")
        Thread(target=server.serve_forever, daemon=True).start()
        client = redis.Redis(host="127.0.0.1", port=server.server_address[1], decode_responses=True)

    cache = NamespacedCache(client)
    try:
        experiment = []
        with TemporaryDirectory(prefix="route-load-") as directory:
            for trial in range(args.trials):
                print(f"trial {trial + 1}", flush=True)
                experiment.append(run(args, cache, directory))
    finally:
        cache.cleanup()
        client.close()
        if server is not None:
            server.shutdown()
            server.server_close()

    report = {
        "variant": args.variant,
        "environment": {"python": platform.python_version(), "os": platform.platform()},
        "workload": {
            "provider_delay_ms_per_call": args.provider_ms,
            "actual_ocr": args.actual_ocr,
            "injected_ocr_ms": None if args.actual_ocr else args.ocr_ms,
            "redis": "real" if args.redis_url else "fakeredis TCP emulator",
            "http": "loopback HTTP, single Uvicorn worker on a separate thread",
            "paid_api_calls": 0,
        },
        "trials": experiment,
    }
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
