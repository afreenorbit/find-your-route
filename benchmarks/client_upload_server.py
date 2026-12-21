"""Run the real route API with local guidance and request-body timing for the browser pilot."""

import os
import sys
from pathlib import Path
from time import perf_counter

import easyocr
import fakeredis
import torch
import uvicorn

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from app.main import app
from app.services import fallback_service as service, route_cache
from ocr_preview import CASES, ticket


class BodyTiming:
    def __init__(self, delegate):
        self.delegate = delegate

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http" or scope["method"] != "POST":
            return await self.delegate(scope, receive, send)
        started = perf_counter()
        body_ms = 0.0
        body_bytes = 0

        async def receive_timed():
            nonlocal body_ms, body_bytes
            message = await receive()
            body_bytes += len(message.get("body", b""))
            if message["type"] == "http.request" and not message.get("more_body"):
                body_ms = (perf_counter() - started) * 1000
            return message

        async def send_timed(message):
            if message["type"] == "http.response.start":
                message["headers"] = [
                    *message["headers"], (b"x-bench-body-ms", f"{body_ms:.3f}".encode()),
                    (b"x-bench-body-bytes", str(body_bytes).encode()),
                ]
            await send(message)

        await self.delegate(scope, receive_timed, send_timed)


if __name__ == "__main__":
    if len(sys.argv) > 1:
        fixtures = Path(sys.argv[1])
        fixtures.mkdir(parents=True, exist_ok=True)
        for name, source, destination, *style in CASES:
            ticket(str(fixtures / f"{name}.jpg"), source, destination, *style)
        from packet_upload import images
        (fixtures / "photo_background.jpg").write_bytes(dict(images())["full"])

    torch.set_num_threads(2)
    reader = easyocr.Reader(["en"], gpu=False, download_enabled=False, verbose=False)
    service.ocr_reader = lambda: reader
    service.OCR_MAX_EDGE = 0
    service.generate_openrouter_response = lambda _: None
    service.generate_local_response = lambda _: None
    route_cache.client = fakeredis.FakeRedis(decode_responses=True)
    uvicorn.run(BodyTiming(app), host="127.0.0.1", port=int(os.getenv("ROUTE_BENCH_PORT", "18762")))
