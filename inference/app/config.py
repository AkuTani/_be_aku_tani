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
    max_detections: int


def _resolve_model_path() -> Path:
    raw = os.getenv("PEST_MODEL_PATH")
    if not raw:
        return DEFAULT_MODEL
    path = Path(raw)
    return path if path.is_absolute() else BASE_DIR / path


def load_settings() -> Settings:
    return Settings(
        model_path=_resolve_model_path(),
        model_version=os.getenv("PEST_MODEL_VERSION", "1.0.0"),
        model_status=os.getenv("PEST_MODEL_STATUS", "provisional"),
        confidence=float(os.getenv("PEST_CONFIDENCE_THRESHOLD", "0.35")),
        iou=float(os.getenv("PEST_IOU_THRESHOLD", "0.5")),
        imgsz=int(os.getenv("PEST_IMGSZ", "640")),
        max_image_mb=int(os.getenv("PEST_MAX_IMAGE_MB", "8")),
        max_dimension=int(os.getenv("PEST_MAX_DIMENSION", "8000")),
        max_detections=int(os.getenv("PEST_MAX_DETECTIONS", "20")),
    )