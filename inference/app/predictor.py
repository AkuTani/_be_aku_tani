from __future__ import annotations

import logging
import math
import threading
import time
from collections.abc import Mapping
from pathlib import Path
from typing import Any

from PIL import Image

from .config import Settings
from .schemas import BBox, Detection

logger = logging.getLogger(__name__)


def _clamp(value: float) -> float:
    return max(0.0, min(1.0, value))


def _as_float(value: Any) -> float:
    if hasattr(value, "item"):
        value = value.item()
    return float(value)


def normalize_names(value: Any) -> dict[int, str]:
    """Normalize Ultralytics names into a ``{class_id: name}`` mapping."""

    if value is None:
        return {}

    if isinstance(value, Mapping):
        result: dict[int, str] = {}
        for raw_id, raw_name in value.items():
            try:
                class_id = int(raw_id)
            except (TypeError, ValueError):
                continue
            if class_id < 0:
                continue
            result[class_id] = str(raw_name)
        return result

    if isinstance(value, (list, tuple)):
        return {index: str(name) for index, name in enumerate(value)}

    return {}


def resolve_device(requested: str, *, model_path: Path | None = None) -> str:
    """Resolve an Ultralytics device string.

    ONNX models use ONNX Runtime. The default requirements install the CPU
    runtime, so ``auto`` selects CPU for ONNX. For CUDA ONNX, install
    onnxruntime-gpu and select cuda explicitly.
    """

    import torch

    value = requested.strip().lower()
    is_onnx = model_path is not None and model_path.suffix.lower() == ".onnx"

    if is_onnx:
        if value == "auto":
            return "cpu"
        if value == "cpu":
            return "cpu"
        if value == "mps":
            raise ValueError("MPS tidak didukung untuk model ONNX")

        if value == "cuda" or value.startswith("cuda") or value.isdigit():
            try:
                import onnxruntime as ort

                providers = ort.get_available_providers()
            except Exception as exc:
                raise ValueError(
                    "ONNX Runtime tidak tersedia untuk device CUDA"
                ) from exc
            if "CUDAExecutionProvider" not in providers:
                raise ValueError(
                    "CUDA untuk ONNX membutuhkan onnxruntime-gpu"
                )
            return "cuda:0" if value == "cuda" else value

        raise ValueError(f"Device tidak dikenal untuk ONNX: {requested}")

    if value == "auto":
        if torch.cuda.is_available():
            return "cuda:0"
        if torch.backends.mps.is_available():
            return "mps"
        return "cpu"

    if value == "cpu":
        return "cpu"

    if value == "mps":
        if not torch.backends.mps.is_available():
            raise ValueError("MPS tidak tersedia")
        return "mps"

    if value == "cuda":
        if not torch.cuda.is_available():
            raise ValueError("CUDA tidak tersedia")
        return "cuda:0"

    if value.startswith("cuda"):
        if not torch.cuda.is_available():
            raise ValueError("CUDA tidak tersedia")
        return value

    if value.isdigit():
        if not torch.cuda.is_available():
            raise ValueError("CUDA tidak tersedia")
        return value

    raise ValueError(f"Device tidak dikenal: {requested}")


def detections_from_result(
    result: Any,
    *,
    width: int,
    height: int,
    names: Mapping[int, str],
    max_detections: int,
) -> list[Detection]:
    """Convert a YOLO result into normalized, safe detections."""

    boxes = getattr(result, "boxes", None)
    if boxes is None or len(boxes) == 0:
        return []

    rows: list[tuple[float, Detection]] = []

    for box in boxes:
        try:
            x1, y1, x2, y2 = (
                float(value) for value in box.xyxy[0].tolist()
            )
            class_id = int(_as_float(box.cls))
            confidence = _as_float(box.conf)
        except (AttributeError, IndexError, TypeError, ValueError):
            continue

        if not all(math.isfinite(value) for value in (x1, y1, x2, y2)):
            continue
        if class_id < 0 or not 0.0 <= confidence <= 1.0:
            continue

        left = round(_clamp(x1 / width), 4)
        top = round(_clamp(y1 / height), 4)
        right = round(_clamp(x2 / width), 4)
        bottom = round(_clamp(y2 / height), 4)

        if right <= left or bottom <= top:
            continue

        known = class_id in names
        rows.append(
            (
                confidence,
                Detection(
                    label=names.get(class_id, f"unknown_{class_id}"),
                    class_id=class_id,
                    class_known=known,
                    confidence=round(confidence, 4),
                    bbox=BBox(
                        x1=left,
                        y1=top,
                        x2=right,
                        y2=bottom,
                    ),
                ),
            )
        )

    rows.sort(key=lambda item: item[0], reverse=True)
    return [detection for _, detection in rows[:max_detections]]


class Predictor:
    def __init__(self, settings: Settings) -> None:
        self.settings = settings
        self.classes: list[str] = []
        self._class_names: dict[int, str] = {}
        self._model = None
        self._device = "cpu"
        self._ready = False
        self._lock = threading.Lock()

    @property
    def ready(self) -> bool:
        return self._ready

    @property
    def device(self) -> str:
        return self._device

    def load(self) -> None:
        if self._ready:
            return

        try:
            from ultralytics import YOLO

            if not self.settings.model_path.exists():
                raise FileNotFoundError(
                    f"model tidak ditemukan: {self.settings.model_path}"
                )

            model = YOLO(str(self.settings.model_path))
            names = normalize_names(getattr(model, "names", None))
            device = resolve_device(
                self.settings.device,
                model_path=self.settings.model_path,
            )

            warmup = Image.new(
                "RGB",
                (self.settings.imgsz, self.settings.imgsz),
                (114, 114, 114),
            )
            model.predict(
                warmup,
                imgsz=self.settings.imgsz,
                conf=self.settings.confidence,
                iou=self.settings.iou,
                max_det=self.settings.max_detections,
                device=device,
                verbose=False,
            )

            self._model = model
            self._class_names = names
            self.classes = [names[index] for index in sorted(names)]
            self._device = device
            self._ready = True
            logger.info(
                "model siap: %s (%d kelas, device=%s)",
                self.settings.model_path,
                len(self.classes),
                self._device,
            )
        except Exception:
            self._ready = False
            self._model = None
            self._class_names = {}
            self.classes = []
            logger.exception("gagal memuat model")

    def predict(self, image: Image.Image) -> tuple[list[Detection], int]:
        if not self._ready or self._model is None:
            raise RuntimeError("model belum siap")

        started = time.perf_counter()
        with self._lock:
            results = self._model.predict(
                image,
                imgsz=self.settings.imgsz,
                conf=self.settings.confidence,
                iou=self.settings.iou,
                max_det=self.settings.max_detections,
                device=self._device,
                verbose=False,
            )
        latency_ms = int((time.perf_counter() - started) * 1000)

        if not results:
            return [], latency_ms

        width, height = image.size
        detections = detections_from_result(
            results[0],
            width=width,
            height=height,
            names=self._class_names,
            max_detections=self.settings.max_detections,
        )
        return detections, latency_ms
