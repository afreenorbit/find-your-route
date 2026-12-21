from contextlib import asynccontextmanager
import logging
import os

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.routes.analyze import router
from app.services.ocr_admission import OcrAdmission

logging.basicConfig(level=os.getenv("LOG_LEVEL", "INFO").upper())
@asynccontextmanager
async def lifespan(app: FastAPI):
    app.state.ocr_admission = OcrAdmission(
        max_waiting=int(os.getenv("ROUTE_OCR_MAX_WAITING", "4")),
        wait_seconds=float(os.getenv("ROUTE_OCR_QUEUE_SECONDS", "8")),
    )
    yield


app = FastAPI(lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["Server-Timing", "Retry-After"],
)

app.include_router(router)


@app.get("/healthz")
async def healthz():
    """Report that the HTTP process is alive without entering the OCR queue."""
    return {"status": "ok"}
