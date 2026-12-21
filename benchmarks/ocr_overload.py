"""Measure overload against the original and bounded OCR upload paths."""

import argparse
import asyncio
import json
import os
import sys
from contextvars import ContextVar
from pathlib import Path
from statistics import median
from time import perf_counter

import httpx
from anyio.to_thread import current_default_thread_limiter

from route_load import percentile, serve, ticket

REQUEST_ID = ContextVar("benchmark_request_id", default="")
PAIR = ("Indiranagar", "Trinity")


class Instrument:
    def __init__(self, app, stats):
        self.app = app
        self.stats = stats

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            return await self.app(scope, receive, send)
        limiter = current_default_thread_limiter()
        if limiter.total_tokens != 8:
            limiter.total_tokens = 8

        request_id = dict(scope["headers"]).get(b"x-benchmark-request", b"").decode()
        tag = REQUEST_ID.set(request_id)
        try:
            async def timing_receive():
                message = await receive()
                if request_id and message["type"] == "http.request" and not message.get("more_body"):
                    self.stats.setdefault(request_id, {})["body_done"] = perf_counter()
                return message

            await self.app(scope, timing_receive, send)
        finally:
            REQUEST_ID.reset(tag)


class TimedReader:
    def __init__(self, reader, stats):
        self.reader = reader
        self.stats = stats

    def readtext(self, *args, **kwargs):
        tag = REQUEST_ID.get()
        if tag:
            self.stats.setdefault(tag, {}).setdefault("ocr_start", perf_counter())
        return self.reader.readtext(*args, **kwargs)


async def run_trial(url, payload, stats, trial, burst):
    async with httpx.AsyncClient(base_url=url, trust_env=False, timeout=120) as client:
        async def scan(request_id):
            start = perf_counter()
            result = await client.post(
                "/route/image", files={"file": ("synthetic.png", payload, "image/png")},
                headers={"x-benchmark-request": request_id},
            )
            data = result.json()
            sample = stats.get(request_id, {})
            wait = ((sample["ocr_start"] - sample["body_done"]) * 1000
                    if {"ocr_start", "body_done"} <= sample.keys() else None)
            queue_seconds = (data.get("metrics") or {}).get("ocr_queue_wait_sec")
            return {
                "status": result.status_code,
                "elapsed_ms": (perf_counter() - start) * 1000,
                "body_to_ocr_ms": wait,
                "ocr_queue_ms": queue_seconds * 1000 if queue_seconds is not None else None,
                "retry_after": result.headers.get("Retry-After"),
                "correct": (data.get("source"), data.get("destination")) ==
                    ("indiranagar", "trinity"),
            }

        probe_timings = {"async": [], "worker": []}

        async def probe(kind, endpoint):
            # A separate connection pool prevents the load generator's client
            # connection limit from shaping the health measurements.
            async with httpx.AsyncClient(base_url=url, trust_env=False, timeout=120) as health:
                while not done.is_set():
                    started = perf_counter()
                    result = await health.get(endpoint)
                    result.raise_for_status()
                    probe_timings[kind].append((perf_counter() - started) * 1000)
                    await asyncio.sleep(0.12)

        done = asyncio.Event()
        started = perf_counter()
        tasks = [asyncio.create_task(scan(f"{trial}-{i}")) for i in range(burst)]
        await asyncio.sleep(0.04)
        probes = [
            asyncio.create_task(probe("async", "/healthz")),
            asyncio.create_task(probe("worker", "/bench/thread-health")),
        ]
        try:
            samples = await asyncio.gather(*tasks)
        finally:
            done.set()
            await asyncio.gather(*probes)
        burst_ms = (perf_counter() - started) * 1000
        recovery = await scan(f"{trial}-recovery")
        if not recovery["correct"] or any(result["status"] == 200 and not result["correct"] for result in samples):
            raise RuntimeError("Expected successful OCR requests to recognize the test ticket")
        return {
            "samples": samples, "probe_samples_ms": probe_timings,
            "burst_elapsed_ms": burst_ms, "first_scan_after_burst": recovery,
        }


def aggregate(trials):
    rows = [row for trial in trials for row in trial["samples"]]
    accepted = [row for row in rows if row["correct"]]
    rejected = [row for row in rows if row["status"] == 503]
    queue_waits = [row["ocr_queue_ms"] for row in accepted if row["ocr_queue_ms"] is not None]
    return {
        "successful": len(accepted), "rejected_503": len(rejected),
        "accepted_p95_ms": percentile([row["elapsed_ms"] for row in accepted], .95),
        "body_to_reader_p95_ms": percentile([row["body_to_ocr_ms"] for row in accepted], .95),
        "accepted_queue_p95_ms": percentile(queue_waits, .95) if queue_waits else None,
        "rejected_p50_ms": median(row["elapsed_ms"] for row in rejected) if rejected else None,
        "async_health_p95_ms": percentile(
            [t for trial in trials for t in trial["probe_samples_ms"]["async"]], .95),
        "worker_health_p95_ms": percentile(
            [t for trial in trials for t in trial["probe_samples_ms"]["worker"]], .95),
        "worker_health_first_probe_p50_ms": median(
            trial["probe_samples_ms"]["worker"][0] for trial in trials),
        "worker_health_max_ms": max(max(trial["probe_samples_ms"]["worker"]) for trial in trials),
        "burst_median_ms": median(trial["burst_elapsed_ms"] for trial in trials),
        "next_scan_median_ms": median(trial["first_scan_after_burst"]["elapsed_ms"] for trial in trials),
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--target", required=True, type=Path)
    parser.add_argument("--variant", required=True, choices=("baseline", "bounded"))
    parser.add_argument("--output", required=True, type=Path)
    parser.add_argument("--trials", default=3, type=int)
    parser.add_argument("--burst", default=12, type=int)
    args = parser.parse_args()
    sys.path.insert(0, str(args.target.resolve()))
    os.environ.update(ROUTE_OCR_MAX_EDGE="0", ROUTE_OCR_MAX_WAITING="3", ROUTE_OCR_QUEUE_SECONDS="1.5")
    import easyocr
    import fakeredis
    import torch
    from app.main import app
    from app.services import fallback_service as service, route_cache

    torch.set_num_threads(2)
    stats = {}
    reader = easyocr.Reader(["en"], gpu=False, download_enabled=False, verbose=False)
    service.ocr_reader = lambda: TimedReader(reader, stats)
    service.generate_openrouter_response = lambda _: "Benchmarked route."
    service.generate_local_response = lambda _: None
    route_cache.client = fakeredis.FakeRedis(decode_responses=True)

    if not any(getattr(route, "path", None) == "/healthz" for route in app.routes):
        @app.get("/healthz")
        async def health():
            return {"status": "ok"}

    @app.get("/bench/thread-health")
    def worker_health():
        return {"status": "ok"}

    payload = ticket(PAIR, actual_ocr=True)
    with serve(Instrument(app, stats)) as url, httpx.Client(trust_env=False, timeout=120) as client:
        warm = client.post(url + "/route/image", files={"file": ("warm.png", payload, "image/png")})
        if warm.json().get("source") != "indiranagar":
            raise RuntimeError("Could not warm the real OCR reader")
        trials = [asyncio.run(run_trial(url, payload, stats, i, args.burst)) for i in range(args.trials)]
    report = {
        "variant": args.variant, "requests_per_burst": args.burst, "worker_limit": 8,
        "queue_limit_in_bounded_variant": 3, "deadline_ms_in_bounded_variant": 1500,
        "paid_api_calls": 0, "trials": trials, "summary": aggregate(trials),
    }
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(report, indent=2) + "\n", encoding="utf8")
    print(report["summary"])


if __name__ == "__main__":
    main()
