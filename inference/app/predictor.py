from __future__ import annotations

import logging
import threading
import time

from PIL import Image

from .config import Settings
from .schemas import BBox, Detection

logger = logging.getLogger(__name__)


def _clamp(value: float) -> float:
    return max(0.0, min(1.0, value))


class Predictor:
    def __init__(self, settings: Settings) -> None:
        self.settings = settings
        self.classes: list[str] = []
        self._model = None
        self._ready = False
        self._lock = threading.Lock()

    @property
    def ready(self) -> bool:
        return self._ready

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
            self.classes = [model.names[i] for i in sorted(model.names)]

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
                verbose=False,
            )

            self._model = model
            self._ready = True
            logger.info(
                "model siap: %s (%d kelas)", self.settings.model_path, len(self.classes)
            )
        except Exception:
            logger.exception("gagal memuat model")
            self._ready = False

    def predict(self, image: Image.Image) -> tuple[list[Detection], int]:
        if not self._ready or self._model is None:
            raise RuntimeError("model belum siap")

        started = time.perf_counter()
        with self._lock:
            result = self._model.predict(
                image,
                imgsz=self.settings.imgsz,
                conf=self.settings.confidence,
                iou=self.settings.iou,
                max_det=self.settings.max_detections,
                verbose=False,
            )[0]
        latency_ms = int((time.perf_counter() - started) * 1000)

        width, height = image.size
        detections: list[Detection] = []

        for box in result.boxes:
            x1, y1, x2, y2 = (float(value) for value in box.xyxy[0].tolist())
            detections.append(
                Detection(
                    label=result.names[int(box.cls)],
                    confidence=round(float(box.conf), 4),
                    bbox=BBox(
                        x1=round(_clamp(x1 / width), 4),
                        y1=round(_clamp(y1 / height), 4),
                        x2=round(_clamp(x2 / width), 4),
                        y2=round(_clamp(y2 / height), 4),
                    ),
                )
            )

        detections.sort(key=lambda item: item.confidence, reverse=True)
        return detections[: self.settings.max_detections], latency_ms