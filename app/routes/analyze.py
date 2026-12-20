"""Upload entry point for ticket analysis."""

from pathlib import Path
from tempfile import TemporaryDirectory

from fastapi import APIRouter, File, HTTPException, UploadFile

from app.services.fallback_service import analyze_ticket_image

router = APIRouter()
MAX_IMAGE_BYTES = 10 * 1024 * 1024


@router.post("/route/image")
def route_analysis_image(file: UploadFile = File(...)):
    # FastAPI runs synchronous endpoints in its thread pool. OCR and synchronous
    # HTTP clients can block that thread while the event loop keeps serving.
    content = file.file.read(MAX_IMAGE_BYTES + 1)
    if not content:
        raise HTTPException(status_code=400, detail="Ticket image is empty.")
    if len(content) > MAX_IMAGE_BYTES:
        raise HTTPException(status_code=413, detail="Ticket image exceeds 10 MiB.")
    # Ignore the client filename and remove the file when the request completes.
    with TemporaryDirectory(prefix="route-ticket-") as directory:
        path = Path(directory) / "ticket-image"
        path.write_bytes(content)
        return analyze_ticket_image(str(path))
