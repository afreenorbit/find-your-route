import asyncio
from threading import Event

import httpx
import pytest

from app.main import app
from app.routes import analyze
from app.services.ocr_admission import OcrAdmission, OcrBusy


def test_ocr_queue_deadline_and_recovery():
    async def exercise():
        admission = OcrAdmission(max_waiting=1, wait_seconds=.02)

        async def expect_timeout():
            with pytest.raises(OcrBusy, match="queue_timeout"):
                async with admission.slot():
                    pytest.fail("Timed-out request entered the OCR slot.")

        async with admission.slot():
            await expect_timeout()
            assert admission.waiting == 0
        async with admission.slot() as waited:
            assert waited < .02

    asyncio.run(exercise())


def test_upload_rejects_overload_and_health_stays_responsive(monkeypatch):
    started, release = Event(), Event()

    def blocked_ocr(file):
        started.set()
        assert release.wait(5)
        return None

    monkeypatch.setenv("ROUTE_OCR_MAX_WAITING", "0")
    monkeypatch.setattr(analyze, "_read_ticket", blocked_ocr)
    monkeypatch.setattr(analyze, "complete_ticket", lambda *_: {"route_info": {}})

    async def exercise():
        async with app.router.lifespan_context(app):
            async with httpx.AsyncClient(
                transport=httpx.ASGITransport(app), base_url="http://test"
            ) as client:
                async def upload():
                    return await client.post("/route/image", files={"file": ("test.jpg", b"x")})

                busy = asyncio.create_task(upload())
                try:
                    assert await asyncio.to_thread(started.wait, 3)
                    status = await asyncio.wait_for(client.get("/healthz"), 1)
                    assert status.json() == {"status": "ok"}
                    rejected = await asyncio.wait_for(upload(), 1)
                    assert rejected.status_code == 503
                    assert rejected.headers["Retry-After"] == "2"
                    assert rejected.headers["Server-Timing"].startswith("ocr_queue;dur=")
                finally:
                    release.set()
                assert (await busy).status_code == 200
                assert (await upload()).status_code == 200

    asyncio.run(exercise())
