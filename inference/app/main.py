from __future__ import annotations

import logging
import time
from contextlib import asynccontextmanager

from fastapi import FastAPI, File, Response, UploadFile
from fastapi.responses import JSONResponse

from .config import load_settings
from .predictor import Predictor
from .schemas import (
    HealthResponse,
    ImageInfo,
    PredictResponse,
)
from .validation import InputError, decode_image

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(levelname)s %(name)s %(message)s",
)
logger = logging.getLogger("akutani.inference")

settings = load_settings()
predictor = Predictor(settings)
STARTED = time.monotonic()


@asynccontextmanager
async def lifespan(app: FastAPI):
    predictor.load()
    yield


app = FastAPI(
    title="AkuTani Pest Inference",
    version=settings.model_version,
    lifespan=lifespan,
)


@app.exception_handler(InputError)
async def handle_input_error(request, exc: InputError):
    return JSONResponse(
        status_code=exc.status_code,
        content={"error": {"code": exc.code, "message": exc.message}},
    )


@app.get("/health", response_model=HealthResponse)
def health(response: Response) -> HealthResponse:
    if not predictor.ready:
        response.status_code = 503
    return HealthResponse(
        status="ok" if predictor.ready else "error",
        ready=predictor.ready,
        model_version=settings.model_version,
        model_status=settings.model_status,
        imgsz=settings.imgsz,
        classes=predictor.classes,
        uptime_s=round(time.monotonic() - STARTED, 1),
    )


@app.post("/predict", response_model=PredictResponse)
def predict(file: UploadFile = File(...)) -> PredictResponse:
    if not predictor.ready:
        raise InputError(503, "MODEL_NOT_READY", "Model belum siap.")

    limit = settings.max_image_mb * 1024 * 1024
    data = file.file.read(limit + 1)

    image = decode_image(
        data,
        max_image_mb=settings.max_image_mb,
        max_dimension=settings.max_dimension,
    )

    try:
        detections, latency_ms = predictor.predict(image)
    except Exception as exc:
        logger.exception("inferensi gagal")
        raise InputError(
            500, "INFERENCE_FAILED", "Inferensi gagal."
        ) from exc

    logger.info(
        "predict model=%s size=%dx%d count=%d latency_ms=%d",
        settings.model_version,
        image.width,
        image.height,
        len(detections),
        latency_ms,
    )

    return PredictResponse(
        model_version=settings.model_version,
        model_status=settings.model_status,
        image=ImageInfo(width=image.width, height=image.height),
        detections=detections,
        count=len(detections),
        latency_ms=latency_ms,
    )