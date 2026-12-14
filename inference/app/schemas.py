from pydantic import BaseModel


class BBox(BaseModel):
    x1: float
    y1: float
    x2: float
    y2: float


class Detection(BaseModel):
    label: str
    confidence: float
    bbox: BBox


class ImageInfo(BaseModel):
    width: int
    height: int


class PredictResponse(BaseModel):
    model_version: str
    model_status: str
    image: ImageInfo
    detections: list[Detection]
    count: int
    latency_ms: int


class HealthResponse(BaseModel):
    status: str
    ready: bool
    model_version: str
    model_status: str
    imgsz: int
    classes: list[str]
    uptime_s: float


class ErrorBody(BaseModel):
    code: str
    message: str


class ErrorResponse(BaseModel):
    error: ErrorBody