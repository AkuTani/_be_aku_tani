from __future__ import annotations

import logging
import re
import time
import uuid
from contextlib import asynccontextmanager

from fastapi import FastAPI, File, Request, Response, UploadFile
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

from .config import load_settings
from .predictor import Predictor
from .schemas import (
    ErrorBody,
    ErrorResponse,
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

_REQUEST_ID_RE = re.compile(r"^[A-Za-z0-9._-]{1,64}$")


def _get_request_id(request: Request) -> str:
    incoming = request.headers.get("x-request-id", "")
    if _REQUEST_ID_RE.fullmatch(incoming):
        return incoming
    return uuid.uuid4().hex


def _error_response(
    request: Request,
    status_code: int,
    code: str,
    message: str,
) -> JSONResponse:
    request_id = getattr(request.state, "request_id", None) or uuid.uuid4().hex
    payload = ErrorResponse(
        error=ErrorBody(
            code=code,
            message=message,
            request_id=request_id,
        )
    )
    return JSONResponse(
        status_code=status_code,
        content=payload.model_dump(mode="json"),
        headers={"X-Request-ID": request_id},
    )


@asynccontextmanager
async def lifespan(app: FastAPI):
    predictor.load()
    yield


app = FastAPI(
    title="AkuTani Pest Inference",
    version=settings.model_version,
    lifespan=lifespan,
)


@app.middleware("http")
async def request_context(request: Request, call_next):
    request.state.request_id = _get_request_id(request)

    if request.method == "POST" and request.url.path == "/predict":
        raw_length = request.headers.get("content-length")
        if raw_length is not None and raw_length.isdigit():
            request_limit = settings.max_image_mb * 1024 * 1024 + 1_000_000
            if int(raw_length) > request_limit:
                return _error_response(
                    request,
                    413,
                    "FILE_TOO_LARGE",
                    f"Ukuran maksimal {settings.max_image_mb} MB.",
                )

    response = await call_next(request)
    response.headers["X-Request-ID"] = request.state.request_id
    return response


@app.exception_handler(InputError)
async def handle_input_error(request: Request, exc: InputError) -> JSONResponse:
    return _error_response(request, exc.status_code, exc.code, exc.message)


@app.exception_handler(RequestValidationError)
async def handle_validation_error(
    request: Request,
    exc: RequestValidationError,
) -> JSONResponse:
    return _error_response(
        request,
        422,
        "INVALID_REQUEST",
        "Request tidak valid.",
    )


@app.exception_handler(StarletteHTTPException)
async def handle_http_error(
    request: Request,
    exc: StarletteHTTPException,
) -> JSONResponse:
    code = {
        404: "NOT_FOUND",
        405: "METHOD_NOT_ALLOWED",
    }.get(exc.status_code, "HTTP_ERROR")
    message = {
        404: "Endpoint tidak ditemukan.",
        405: "Method tidak diizinkan.",
    }.get(exc.status_code, "HTTP error.")
    return _error_response(request, exc.status_code, code, message)


@app.exception_handler(Exception)
async def handle_unexpected_error(
    request: Request,
    exc: Exception,
) -> JSONResponse:
    logger.exception(
        "unhandled error request_id=%s",
        getattr(request.state, "request_id", "-"),
    )
    return _error_response(
        request,
        500,
        "INTERNAL_ERROR",
        "Terjadi kesalahan internal.",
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
        device=predictor.device,
        classes=predictor.classes,
        uptime_s=round(time.monotonic() - STARTED, 1),
    )


@app.post("/predict", response_model=PredictResponse)
def predict(
    request: Request,
    file: UploadFile = File(...),
) -> PredictResponse:
    if not predictor.ready:
        raise InputError(503, "MODEL_NOT_READY", "Model belum siap.")

    request_id = getattr(request.state, "request_id", uuid.uuid4().hex)
    limit = settings.max_image_mb * 1024 * 1024
    data = file.file.read(limit + 1)

    if len(data) > limit:
        raise InputError(
            413,
            "FILE_TOO_LARGE",
            f"Ukuran maksimal {settings.max_image_mb} MB.",
        )

    image = decode_image(
        data,
        max_image_mb=settings.max_image_mb,
        max_dimension=settings.max_dimension,
        max_image_pixels=settings.max_image_pixels,
    )
    width, height = image.size

    try:
        detections, latency_ms = predictor.predict(image)
    except InputError:
        raise
    except Exception as exc:
        logger.exception("inferensi gagal request_id=%s", request_id)
        raise InputError(
            500,
            "INFERENCE_FAILED",
            "Inferensi gagal.",
        ) from exc
    finally:
        image.close()

    logger.info(
        "predict request_id=%s model=%s size=%dx%d count=%d latency_ms=%d",
        request_id,
        settings.model_version,
        width,
        height,
        len(detections),
        latency_ms,
    )

    return PredictResponse(
        request_id=request_id,
        model_version=settings.model_version,
        model_status=settings.model_status,
        image=ImageInfo(width=width, height=height),
        detections=detections,
        count=len(detections),
        latency_ms=latency_ms,
    )
