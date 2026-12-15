import os
from dataclasses import dataclass
from pathlib import Path

from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parents[1]
load_dotenv(BASE_DIR / ".env")

DEFAULT_MODEL = BASE_DIR / "models" / "best.onnx"


@dataclass(frozen=True)
class Settings:
    model_path: Path
    model_version: str
    model_status: str
    confidence: float
    iou: float
    imgsz: int
    max_image_mb: int
    max_dimension: int
    max_image_pixels: int
    max_detections: int
    device: str


def _env_text(name: str, default: str) -> str:
    value = os.getenv(name)
    if value is None or not value.strip():
        return default
    return value.strip()


def _env_int(name: str, default: int) -> int:
    raw = os.getenv(name)
    if raw is None or not raw.strip():
        return default
    try:
        return int(raw)
    except ValueError as exc:
        raise ValueError(f"{name} harus berupa integer: {raw!r}") from exc


def _env_float(name: str, default: float) -> float:
    raw = os.getenv(name)
    if raw is None or not raw.strip():
        return default
    try:
        return float(raw)
    except ValueError as exc:
        raise ValueError(f"{name} harus berupa angka: {raw!r}") from exc


def _resolve_model_path() -> Path:
    raw = os.getenv("PEST_MODEL_PATH")
    if not raw or not raw.strip():
        return DEFAULT_MODEL
    path = Path(raw).expanduser()
    return path if path.is_absolute() else (BASE_DIR / path).resolve()


def load_settings() -> Settings:
    confidence = _env_float("PEST_CONFIDENCE_THRESHOLD", 0.35)
    iou = _env_float("PEST_IOU_THRESHOLD", 0.5)
    imgsz = _env_int("PEST_IMGSZ", 640)
    max_image_mb = _env_int("PEST_MAX_IMAGE_MB", 8)
    max_dimension = _env_int("PEST_MAX_DIMENSION", 8000)
    max_image_pixels = _env_int("PEST_MAX_IMAGE_PIXELS", 25_000_000)
    max_detections = _env_int("PEST_MAX_DETECTIONS", 20)
    device = _env_text("PEST_DEVICE", "auto")

    if not 0.0 < confidence <= 1.0:
        raise ValueError("PEST_CONFIDENCE_THRESHOLD harus di antara 0 dan 1")
    if not 0.0 < iou <= 1.0:
        raise ValueError("PEST_IOU_THRESHOLD harus di antara 0 dan 1")
    if imgsz <= 0 or imgsz % 32 != 0:
        raise ValueError("PEST_IMGSZ harus positif dan kelipatan 32")
    if max_image_mb <= 0:
        raise ValueError("PEST_MAX_IMAGE_MB harus lebih dari 0")
    if max_dimension <= 0:
        raise ValueError("PEST_MAX_DIMENSION harus lebih dari 0")
    if max_image_pixels <= 0:
        raise ValueError("PEST_MAX_IMAGE_PIXELS harus lebih dari 0")
    if not 1 <= max_detections <= 300:
        raise ValueError("PEST_MAX_DETECTIONS harus di antara 1 dan 300")

    return Settings(
        model_path=_resolve_model_path(),
        model_version=_env_text("PEST_MODEL_VERSION", "1.0.0"),
        model_status=_env_text("PEST_MODEL_STATUS", "provisional"),
        confidence=confidence,
        iou=iou,
        imgsz=imgsz,
        max_image_mb=max_image_mb,
        max_dimension=max_dimension,
        max_image_pixels=max_image_pixels,
        max_detections=max_detections,
        device=device,
    )
