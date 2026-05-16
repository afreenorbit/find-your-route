import os
from fastapi import APIRouter, UploadFile, File
from app.services.openrouter_service import analyze_ticket_image

router = APIRouter()

UPLOAD_DIR = "uploads"

os.makedirs(UPLOAD_DIR, exist_ok=True)

@router.post("/route/image")

async def route_analysis_image(
    file: UploadFile = File(...)
):

    file_path = os.path.join(UPLOAD_DIR, file.filename)

    with open(file_path, "wb") as f:
        content = await file.read()
        f.write(content)

    result = analyze_ticket_image(file_path)

    return result