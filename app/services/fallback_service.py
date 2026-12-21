"""OCR, deterministic routing, and optional provider-generated guidance."""

import hashlib
import json
import logging
import os
import re
from functools import lru_cache
from pathlib import Path
from threading import Lock
from time import perf_counter

import requests
from dotenv import load_dotenv

load_dotenv()

from app.services.route_cache import SingleFlight, get_cached, store_cached

logger = logging.getLogger(__name__)
DATA_PATH = Path(__file__).resolve().parents[1] / "data.json"
DATA_BYTES = DATA_PATH.read_bytes()
METRO_DATA = json.loads(DATA_BYTES)
OPENROUTER_API_KEY = os.getenv("OPENROUTER_API_KEY")
OPENROUTER_MODEL = os.getenv("OPENROUTER_MODEL", "google/gemma-4-31b-it:free")
OLLAMA_MODEL = os.getenv("OLLAMA_MODEL", "gemma4:e2b")
OLLAMA_BASE_URL = os.getenv("OLLAMA_BASE_URL", "http://127.0.0.1:11434").rstrip("/")
OPENROUTER_READ_TIMEOUT = float(os.getenv("OPENROUTER_READ_TIMEOUT_SECONDS", "12"))
OLLAMA_READ_TIMEOUT = float(os.getenv("OLLAMA_READ_TIMEOUT_SECONDS", "15"))
OCR_MAX_EDGE = int(os.getenv("ROUTE_OCR_MAX_EDGE", "0"))
GUIDANCE_VERSION = "v2"


def cache_version(data_bytes: bytes) -> str:
    configuration = json.dumps([GUIDANCE_VERSION, OPENROUTER_MODEL, OLLAMA_MODEL]).encode()
    return hashlib.sha256(data_bytes + configuration).hexdigest()[:20]


CACHE_VERSION = cache_version(DATA_BYTES)
FLIGHTS = SingleFlight()
OCR_LOCK = Lock()


@lru_cache(maxsize=1)
def ocr_reader():
    import easyocr

    return easyocr.Reader(["en"], verbose=False)


def normalize_station_name(name: str):

    name = name.lower().strip()

    aliases = {

        "majestic":
        "nadaprabhu kempegowda station (majestic)",

        "mg road":
        "mahatma gandhi road",

        "kr puram":
        "krishnarajapura (k.r. pura)",

        "hosahalli":
        "sri balagangadharanatha swamiji station, hosahalli"
    }

    return aliases.get(name, name)



def extract_text_from_image(image_path: str):

    with OCR_LOCK:
        result = ocr_reader().readtext(image_path, detail=0)

    extracted_text = "\n".join(result)

    return extracted_text


def extract_text_from_preview(image_path: str, max_edge: int) -> str | None:
    """Run OCR on a smaller copy only when the original exceeds the limit."""
    import numpy as np
    from PIL import Image, ImageOps

    try:
        with Image.open(image_path) as image:
            if max(image.size) <= max_edge:
                return None
            oriented = ImageOps.exif_transpose(image)
            oriented.thumbnail((max_edge, max_edge), Image.Resampling.LANCZOS)
            pixels = np.asarray(oriented.convert("RGB"))[:, :, ::-1].copy()
    except OSError:
        return None
    with OCR_LOCK:
        return "\n".join(ocr_reader().readtext(pixels, detail=0))


def extract_source_destination(text: str):
    lines = [line.strip() for line in text.split('\n') if line.strip()]
    source = None
    destination = None
    
    for i, line in enumerate(lines):
        if re.match(r"^(?:source\s*station|source|from)$", line, re.IGNORECASE):
            if i + 1 < len(lines):
                if not re.match(r"^(?:destination\s*station|destination|dest|to)$", lines[i+1], re.IGNORECASE):
                    source = lines[i+1].strip()
        elif re.match(r"^(?:destination\s*station|destination|dest|to)$", line, re.IGNORECASE):
            if i + 1 < len(lines):
                if not re.match(r"^(?:source\s*station|source|from)$", lines[i+1], re.IGNORECASE):
                    destination = lines[i+1].strip()
                    
    source_same_line = re.search(r"(?:source\s*station|source|from)\s*[:\-=]?\s*(.+)", text, re.IGNORECASE)
    destination_same_line = re.search(r"(?:destination\s*station|destination|dest|to)\s*[:\-=]?\s*(.+)", text, re.IGNORECASE)
    
    if not source and source_same_line:
        cand = source_same_line.group(1).strip()
        if cand and not re.match(r"^(?:station|:)$", cand, re.IGNORECASE):
            source = cand
            
    if not destination and destination_same_line:
        cand = destination_same_line.group(1).strip()
        if cand and not re.match(r"^(?:station|:)$", cand, re.IGNORECASE):
            destination = cand
            
    if not source:
        m = re.search(r"(?:source\s*station|source|from)\s*[\n\r]+\s*([^\n\r]+)", text, re.IGNORECASE)
        if m:
            source = m.group(1).strip()
            
    if not destination:
        m = re.search(r"(?:destination\s*station|destination|dest|to)\s*[\n\r]+\s*([^\n\r]+)", text, re.IGNORECASE)
        if m:
            destination = m.group(1).strip()

    if source:
        source = re.sub(r"^[:\-\s=]+|[:\-\s=]+$", "", source).strip()
    if destination:
        destination = re.sub(r"^[:\-\s=]+|[:\-\s=]+$", "", destination).strip()

    return source, destination

def find_route(source: str, destination: str):

    source = normalize_station_name(source)

    destination = normalize_station_name(destination)

    for line in METRO_DATA["metro_lines"]:

        stations = line["stations"]

        stations_lower = [
            s.lower() for s in stations
        ]

        if (
            source in stations_lower
            and
            destination in stations_lower
        ):

            source_idx = stations_lower.index(source)

            dest_idx = stations_lower.index(destination)


            path = stations[min(source_idx, dest_idx):max(source_idx, dest_idx) + 1]
            if source_idx > dest_idx:
                path.reverse()
            return {
                "line": line["line_name"],

                "stops": abs(
                    dest_idx - source_idx
                ),

                "stations_between": path,
            }

    return None


def build_prompt(
    source: str,
    destination: str,
    route_info: dict
):

    return f"""
    User wants to travel from {source} to {destination}.

    Metro Line:
    {route_info['line']}

    Number of Stops:
    {route_info['stops']}

    Stations:
    {", ".join(route_info['stations_between'])}

    Give concise and helpful metro travel guidance.

    Mention:
    - line name
    - stop count
    - important interchange stations
    - estimated simplicity of travel

    Keep response short and practical.
    """




def generate_openrouter_response(prompt: str) -> str | None:
    if not OPENROUTER_API_KEY:
        return None
    try:
        response = requests.post(
            "https://openrouter.ai/api/v1/chat/completions",
            headers={"Authorization": f"Bearer {OPENROUTER_API_KEY}"},
            json={"model": OPENROUTER_MODEL, "messages": [{"role": "user", "content": prompt}]},
            timeout=(2, OPENROUTER_READ_TIMEOUT),
        )
        response.raise_for_status()
        content = response.json()["choices"][0]["message"].get("content")
        if isinstance(content, str) and content.strip():
            return content
    except (requests.RequestException, ValueError, KeyError, IndexError, TypeError, AttributeError) as error:
        logger.info("route_provider_failed provider=openrouter kind=%s", type(error).__name__)
    return None


def generate_local_response(prompt: str) -> str | None:
    try:
        response = requests.post(
            f"{OLLAMA_BASE_URL}/api/generate",
            json={"model": OLLAMA_MODEL, "prompt": prompt, "stream": False},
            timeout=(2, OLLAMA_READ_TIMEOUT),
        )
        response.raise_for_status()
        content = response.json()["response"]
        if isinstance(content, str) and content.strip():
            return content
    except (requests.RequestException, ValueError, KeyError, TypeError) as error:
        logger.info("route_provider_failed provider=ollama kind=%s", type(error).__name__)
    return None


def guidance_cache_key(source: str, destination: str) -> str:
    pair = json.dumps([source, destination], ensure_ascii=False)
    return f"route-guidance:{CACHE_VERSION}:{pair}"


def generate_guidance(
    source: str, destination: str, route: dict, key: str
) -> tuple[dict, str, float]:
    # A previous leader may have written the cache between the caller's miss
    # and this thread becoming the new leader.
    cached = get_cached(key)
    if cached is not None:
        return cached, "hit", 0.0

    prompt = build_prompt(source, destination, route)
    inference_started = perf_counter()
    provider = "openrouter"
    response = generate_openrouter_response(prompt)
    if response is None:
        provider = "ollama"
        response = generate_local_response(prompt)
    inference_time = perf_counter() - inference_started
    if response is None:
        provider = "deterministic"
        response = (
            f"Take the {route['line']} from {route['stations_between'][0]} to "
            f"{route['stations_between'][-1]} ({route['stops']} stops)."
        )

    value = {"route_info": route, "provider": provider, "response": response}
    # Keep provider recovery observable on the next request after a full outage.
    if provider != "deterministic":
        store_cached(key, value)
    return value, "miss", inference_time


def resolve_ticket(image_path: str) -> tuple:
    ocr_time = retrieval_time = 0.0

    def attempt(read):
        nonlocal ocr_time, retrieval_time
        started = perf_counter()
        extracted = read()
        ocr_time += perf_counter() - started
        if extracted is None:
            return None
        started = perf_counter()
        source, destination = extract_source_destination(extracted)
        source = normalize_station_name(source) if source else None
        destination = normalize_station_name(destination) if destination else None
        route = find_route(source, destination) if source and destination else None
        retrieval_time += perf_counter() - started
        return extracted, source, destination, route

    preview = None
    if OCR_MAX_EDGE > 0:
        preview = attempt(lambda: extract_text_from_preview(image_path, OCR_MAX_EDGE))
    if preview is not None and preview[3]:
        return (*preview, "preview", ocr_time, retrieval_time)
    original = attempt(lambda: extract_text_from_image(image_path))
    path = "original_retry" if preview is not None else "original"
    return (*original, path, ocr_time, retrieval_time)


def analyze_ticket_image(image_path: str) -> dict:
    started = perf_counter()
    return complete_ticket(resolve_ticket(image_path), started)


def complete_ticket(resolved: tuple, started: float) -> dict:
    extracted_text, source, destination, route_info, ocr_path, ocr_time, retrieval_time = resolved
    if not source or not destination:
        return {"error": "Could not detect source/destination.", "ocr_text": extracted_text}
    if route_info is None:
        return {"error": "No route found."}

    guidance_started = perf_counter()
    key = guidance_cache_key(source, destination)
    cached = get_cached(key)
    if cached is not None:
        guidance, cache_status, inference_time = cached, "hit", 0.0
    else:
        (guidance, cache_status, inference_time), coalesced = FLIGHTS.run(
            key, lambda: generate_guidance(source, destination, route_info, key)
        )
        if coalesced:
            cache_status = "coalesced"
            inference_time = 0.0

    finished = perf_counter()
    total_time = finished - started
    logger.info(
        "route_analyzed cache_status=%s provider=%s ocr_path=%s duration_ms=%.1f",
        cache_status, guidance["provider"], ocr_path, total_time * 1000,
    )
    return {
        **guidance,
        "cache_hit": cache_status == "hit",
        "fallback_used": guidance["provider"] != "openrouter",
        "ocr_text": extracted_text,
        "source": source,
        "destination": destination,
        "metrics": {
            "cache_hit": cache_status == "hit",
            "cache_status": cache_status,
            "ocr_time_sec": round(ocr_time, 3),
            "ocr_path": ocr_path,
            "retrieval_time_sec": round(retrieval_time, 3),
            "inference_time_sec": round(inference_time, 3),
            "guidance_time_sec": round(finished - guidance_started, 3),
            "total_duration_sec": round(total_time, 3),
        },
    }
