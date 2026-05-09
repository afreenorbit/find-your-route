from fastapi import APIRouter, UploadFile, File, Form

from app.services.ollama_service import analyze_image_with_gemma

from app.utils.timer import Timer

router = APIRouter()


@router.post("/analyze")
async def analyze_route(

    file: UploadFile = File(...),

    source: str = Form(...),

    destination: str = Form(...)
):

    total_timer = Timer()

    # ----------------------------
    # Read image
    # ----------------------------

    read_timer = Timer()

    image_data = await file.read()

    read_time = read_timer.elapsed()

    # ----------------------------
    # Run pipeline
    # ----------------------------

    gemma_timer = Timer()

    result = analyze_image_with_gemma(
        image_data,
        source,
        destination
    )

    gemma_time = gemma_timer.elapsed()

    total_time = total_timer.elapsed()

    return {

        "filename": file.filename,

        "source": source,

        "destination": destination,

        "timings": {
            "image_read_time": read_time,
            "gemma_time": gemma_time,
            "total_time": total_time
        },

        "gemma_response": result
    }