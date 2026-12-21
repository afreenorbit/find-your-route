"""Upload entry point for ticket analysis."""

import logging
from pathlib import Path
from tempfile import TemporaryDirectory
from time import perf_counter

from anyio import to_thread
from fastapi import APIRouter, File, HTTPException, Request, Response, UploadFile

from app.services.fallback_service import complete_ticket, resolve_ticket
from app.services.ocr_admission import OcrBusy

router = APIRouter()
logger = logging.getLogger(__name__)
MAX_IMAGE_BYTES = 10 * 1024 * 1024
TIMING_FIELDS = {
    "ocr": "ocr_time_sec",
    "ocr_queue": "ocr_queue_wait_sec",
    "route": "retrieval_time_sec",
    "guidance": "guidance_time_sec",
    "pipeline": "total_duration_sec",
}


def _read_ticket(file: UploadFile):
    content = file.file.read(MAX_IMAGE_BYTES + 1)
    if not content:
        raise HTTPException(status_code=400, detail="Ticket image is empty.")
    if len(content) > MAX_IMAGE_BYTES:
        raise HTTPException(status_code=413, detail="Ticket image exceeds 10 MiB.")
    # Ignore the client filename and remove the file when the request completes.
    with TemporaryDirectory(prefix="route-ticket-") as directory:
        path = Path(directory) / "ticket-image"
        path.write_bytes(content)
        return resolve_ticket(str(path))


@router.post("/route/image")
async def route_analysis_image(request: Request, response: Response, file: UploadFile = File(...)):
    if file.size == 0:
        raise HTTPException(status_code=400, detail="Ticket image is empty.")
    if file.size is not None and file.size > MAX_IMAGE_BYTES:
        raise HTTPException(status_code=413, detail="Ticket image exceeds 10 MiB.")
    started = perf_counter()
    try:
        async with request.app.state.ocr_admission.slot() as queue_wait:
            # Keep the slot until the synchronous OCR work has actually finished.
            resolved = await to_thread.run_sync(_read_ticket, file)
    except OcrBusy as error:
        logger.info("ocr_overload reason=%s queue_ms=%.1f", error.reason, error.wait_seconds * 1000)
        raise HTTPException(
            status_code=503,
            detail="Ticket scanning is busy. Try again shortly.",
            headers={"Retry-After": "2", "Server-Timing": f"ocr_queue;dur={error.wait_seconds * 1000:.0f}"},
        ) from error
    # Guidance and its network waits do not hold the OCR slot.
    result = await to_thread.run_sync(complete_ticket, resolved, started)
    metrics = result.get("metrics")
    if metrics:
        metrics["ocr_queue_wait_sec"] = round(queue_wait, 3)
        response.headers["Server-Timing"] = ", ".join(
            f"{name};dur={metrics[field] * 1000:.0f}"
            for name, field in TIMING_FIELDS.items()
        )
    return result
