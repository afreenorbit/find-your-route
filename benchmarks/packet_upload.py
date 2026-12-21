"""Measure local TLS ticket uploads with optional sender pacing and packet capture."""

import argparse
import asyncio
import io
import json
import ssl
import sys
from pathlib import Path
from statistics import median
from time import perf_counter, time

import httpx
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

from route_load import serve

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
BOUNDARY = "route-upload-experiment"


def images():
    # Synthetic photo-like background with an opaque ticket and readable text.
    generator = np.random.default_rng(20261221)
    pixels = generator.normal(128, 45, (720, 1520)).clip(0, 255).astype("uint8")
    image = Image.fromarray(pixels).convert("RGB").filter(ImageFilter.GaussianBlur(1.1))
    draw = ImageDraw.Draw(image)
    draw.rectangle((80, 110, 1440, 590), fill="white")
    font = ImageFont.load_default(size=72)
    draw.text((145, 185), "Source: Indiranagar", fill="black", font=font)
    draw.text((145, 360), "Destination: Trinity", fill="black", font=font)
    for name, size in (("full", image.size), ("resized", (760, 360))):
        jpeg = io.BytesIO()
        image.resize(size, Image.Resampling.LANCZOS).save(jpeg, "JPEG", quality=85)
        yield name, jpeg.getvalue()


def multipart(image):
    prefix = (
        f"--{BOUNDARY}\r\nContent-Disposition: form-data; name=\"file\"; "
        'filename="synthetic-ticket.jpg"\r\nContent-Type: image/jpeg\r\n\r\n'
    )
    return prefix.encode() + image + f"\r\n--{BOUNDARY}--\r\n".encode()


async def upload_chunks(body, bytes_per_second):
    if not bytes_per_second:
        yield body
        return
    start = perf_counter()
    for offset in range(0, len(body), 16_384):
        chunk = body[offset:offset + 16_384]
        due = start + (offset + len(chunk)) / bytes_per_second
        await asyncio.sleep(max(0, due - perf_counter()))
        yield chunk


class UploadClock:
    def __init__(self, app, results):
        self.app = app
        self.results = results

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            return await self.app(scope, receive, send)
        started = perf_counter()
        request_id = dict(scope["headers"])[b"x-run-id"].decode()
        stamp = {"server_request_epoch": time()}

        async def receive_timed():
            message = await receive()
            if message["type"] == "http.request" and not message.get("more_body"):
                stamp["server_body_done_epoch"] = time()
                stamp["server_body_receive_ms"] = (perf_counter() - started) * 1000
            return message

        async def send_timed(message):
            if message["type"] == "http.response.start":
                stamp["server_response_epoch"] = time()
                stamp["server_after_body_ms"] = (
                    stamp["server_response_epoch"] - stamp["server_body_done_epoch"]
                ) * 1000
                self.results[request_id] = stamp
            await send(message)

        await self.app(scope, receive_timed, send_timed)


async def run(base_url, certificate, samples, results, *, warmup=True):
    tls = ssl.create_default_context(cafile=str(certificate))
    records = []
    for name, image in images():
        body = multipart(image)
        for label, rate in (("unpaced", 0), ("paced_128_KiB_s", 128 * 1024)):
            async with httpx.AsyncClient(
                base_url=base_url, verify=tls, trust_env=False, timeout=45
            ) as client:
                for index in range(samples + int(warmup)):
                    request_id = "warmup" if warmup else f"{name}-{label}-{index}"
                    events = {}

                    async def trace(event, details):
                        events[event] = perf_counter()

                    started = perf_counter()
                    start_epoch = time()
                    response = await client.post(
                        "/route/image", content=upload_chunks(body, rate),
                        headers={
                            "Content-Type": f"multipart/form-data; boundary={BOUNDARY}",
                            "Content-Length": str(len(body)), "X-Run-Id": request_id,
                        },
                        extensions={"trace": trace},
                    )
                    response.raise_for_status()
                    record = response.json()
                    assert (record.get("source"), record.get("destination")) == (
                        "indiranagar", "trinity"
                    ), record.get("error")
                    if request_id == "warmup":
                        # The first measured request should still see a fresh connection.
                        warmup = False
                        break
                    records.append({
                        "id": request_id, "image": name, "profile": label,
                        "image_bytes": len(image), "multipart_bytes": len(body),
                        "start_epoch": start_epoch, "end_epoch": time(),
                        "fresh_connection": "connection.start_tls.started" in events,
                        "client_total_ms": (perf_counter() - started) * 1000,
                        "ocr_ms": record["metrics"]["ocr_time_sec"] * 1000,
                        **results[request_id],
                    })
                    if index + 1 < samples:
                        await asyncio.sleep(0.08)
            if request_id == "warmup":
                # Prime the reader using a separate client, then redo this scenario.
                return await run(base_url, certificate, samples, results, warmup=False)

    return records



def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--certificate", type=Path, required=True)
    parser.add_argument("--key", type=Path, required=True)
    parser.add_argument("--port", type=int, default=18443)
    parser.add_argument("--samples", type=int, default=3)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    if args.samples < 2:
        parser.error("samples must include a fresh and a reused request")

    import easyocr
    import fakeredis
    import torch
    from app.main import app
    from app.services import fallback_service, route_cache

    torch.set_num_threads(2)
    reader = easyocr.Reader(["en"], gpu=False, download_enabled=False, verbose=False)
    fallback_service.ocr_reader = lambda: reader
    fallback_service.generate_openrouter_response = lambda _: "Synthetic benchmark guidance."
    fallback_service.generate_local_response = lambda _: None
    route_cache.client = fakeredis.FakeRedis(decode_responses=True)
    results = {}
    with serve(UploadClock(app, results), port=args.port, ssl_certfile=str(args.certificate),
               ssl_keyfile=str(args.key)) as base_url:
        records = asyncio.run(run(base_url, args.certificate, args.samples, results))
    summary = {}
    for record in records:
        summary.setdefault((record["image"], record["profile"]), []).append(record)
    aggregates = [{
        "image": name, "profile": profile, "samples": len(rows),
        "image_bytes": rows[0]["image_bytes"],
        **{key: median(row[key] for row in rows) for key in (
            "client_total_ms", "server_body_receive_ms", "server_after_body_ms", "ocr_ms"
        )},
    } for (name, profile), rows in summary.items()]
    report = {"port": args.port, "synthetic": True, "requests": records, "medians": aggregates}
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(aggregates, indent=2))


if __name__ == "__main__":
    main()
