from pathlib import Path
from threading import Event, Lock
from concurrent.futures import ThreadPoolExecutor

import fakeredis
import pytest
import redis
from fastapi.testclient import TestClient

from app.main import app
from app.services import fallback_service as service, route_cache


@pytest.fixture
def route_environment(monkeypatch):
    cache = fakeredis.FakeRedis(decode_responses=True)
    monkeypatch.setattr(route_cache, "client", cache)
    monkeypatch.setattr(service, "extract_text_from_image", lambda path: Path(path).read_text())
    monkeypatch.setattr(service, "FLIGHTS", route_cache.SingleFlight())
    return cache


def send_ticket(client, ticket):
    return client.post("/route/image", files={"file": ("ticket.png", ticket, "image/png")})


def test_upload_contract_cache_ttl_alias_and_direction(monkeypatch, route_environment):
    calls = []
    monkeypatch.setattr(service, "generate_openrouter_response",
                        lambda prompt: calls.append(prompt) or "guidance")
    with TestClient(app) as client:
        first = send_ticket(client, b"Source: Cubbon Park\nDestination: MG Road")
        second = send_ticket(client, b"Source: Cubbon Park\nDestination: Mahatma Gandhi Road")
    assert first.status_code == second.status_code == 200
    assert first.json()["route_info"]["stations_between"] == ["Cubbon Park", "Mahatma Gandhi Road"]
    assert first.json()["metrics"]["cache_status"] == "miss"
    assert second.json()["cache_hit"] is True
    assert second.json()["metrics"]["inference_time_sec"] == 0
    assert set(part.split(";")[0] for part in second.headers["Server-Timing"].split(", ")) == {
        "ocr", "ocr_queue", "route", "guidance", "pipeline"
    }
    assert "Mahatma Gandhi Road" in second.json()["ocr_text"]
    assert len(calls) == 1
    key = service.guidance_cache_key("cubbon park", "mahatma gandhi road")
    assert 0 < route_environment.ttl(key) <= route_cache.CACHE_TTL
    assert service.cache_version(service.DATA_BYTES + b"\n") != service.CACHE_VERSION


def test_provider_outage_recovery_does_not_cache_deterministic(monkeypatch, route_environment):
    monkeypatch.setattr(service, "generate_openrouter_response", lambda _: None)
    monkeypatch.setattr(service, "generate_local_response", lambda _: None)
    with TestClient(app) as client:
        response = send_ticket(client, b"Source: Indiranagar\nDestination: Trinity").json()
        assert response["provider"] == "deterministic"
        assert response["fallback_used"]
        assert response["route_info"]["stations_between"][0] == "Indiranagar"
        assert route_environment.dbsize() == 0
        monkeypatch.setattr(service, "generate_openrouter_response", lambda _: "Recovered")
        recovered = send_ticket(client, b"Source: Indiranagar\nDestination: Trinity").json()
    assert recovered["provider"] == "openrouter"
    assert recovered["response"] == "Recovered"
    assert route_environment.dbsize() == 1


def test_redis_disconnection_fails_open(monkeypatch, route_environment):
    def unavailable(*args, **kwargs):
        raise redis.ConnectionError("test offline")

    monkeypatch.setattr(route_environment, "get", unavailable)
    monkeypatch.setattr(route_environment, "set", unavailable)
    monkeypatch.setattr(service, "generate_openrouter_response", lambda _: None)
    monkeypatch.setattr(service, "generate_local_response", lambda _: "Local guidance")
    with TestClient(app) as client:
        response = send_ticket(client, b"Source: Indiranagar\nDestination: Trinity").json()
    assert response["provider"] == "ollama"
    assert response["metrics"]["cache_status"] == "miss"


def test_upload_rejects_invalid_size_and_removes_private_temp_file(monkeypatch, route_environment):
    from app.routes import analyze

    paths = []
    monkeypatch.setattr(analyze, "MAX_IMAGE_BYTES", 32)
    monkeypatch.setattr(analyze, "resolve_ticket", lambda path: paths.append(Path(path)))
    monkeypatch.setattr(analyze, "complete_ticket", lambda *_: {"route_info": {}})
    with TestClient(app) as client:
        assert send_ticket(client, b"").status_code == 400
        assert send_ticket(client, b"a" * 33).status_code == 413
        assert send_ticket(client, b"ticket").status_code == 200
    assert len(paths) == 1
    assert not paths[0].exists()


def test_singleflight_shares_generation_and_cleans_up():
    flight = route_cache.SingleFlight()
    ready, follower_waiting, release = Event(), Event(), Event()
    calls = []
    call_lock = Lock()

    def compute():
        with call_lock:
            calls.append("compute")
        ready.set()
        assert release.wait(timeout=5)
        return "guidance"

    with ThreadPoolExecutor(max_workers=2) as executor:
        leader = executor.submit(flight.run, "a", compute)
        assert ready.wait(timeout=5)
        future = flight.pending["a"]
        original_result = future.result

        def signal_result():
            follower_waiting.set()
            return original_result()

        future.result = signal_result
        follower = executor.submit(flight.run, "a", compute)
        try:
            assert follower_waiting.wait(timeout=5)
        finally:
            release.set()
        assert leader.result() == ("guidance", False)
        assert follower.result() == ("guidance", True)
    assert len(calls) == 1
    assert not flight.pending


def test_preview_is_bounded_and_small_inputs_use_original(tmp_path, monkeypatch):
    from PIL import Image

    path = tmp_path / "ticket.png"
    Image.new("RGB", (100, 40), (10, 20, 30)).save(path)
    shapes = []

    class Reader:
        def readtext(self, pixels, *, detail):
            shapes.append(pixels.shape)
            assert tuple(pixels[0, 0]) == (30, 20, 10)
            return ["Source: Indiranagar", "Destination: Trinity"]

    monkeypatch.setattr(service, "ocr_reader", Reader)
    assert service.extract_text_from_preview(str(path), 50)
    assert service.extract_text_from_preview(str(path), 110) is None
    assert shapes == [(20, 50, 3)]


def test_preview_failure_retries_original_and_valid_preview_skips_it(monkeypatch):
    text = "Source: Indiranagar\nDestination: Trinity"
    originals = []
    monkeypatch.setattr(service, "OCR_MAX_EDGE", 960)
    monkeypatch.setattr(service, "extract_text_from_image",
                        lambda path: originals.append(path) or text)
    monkeypatch.setattr(service, "extract_text_from_preview", lambda *_: "Unreadable")
    assert service.resolve_ticket("ticket")[1:3] == ("indiranagar", "trinity")
    assert originals == ["ticket"]
    monkeypatch.setattr(service, "extract_text_from_preview", lambda *_: text)
    assert service.resolve_ticket("ticket")[4] == "preview"
    assert originals == ["ticket"]
