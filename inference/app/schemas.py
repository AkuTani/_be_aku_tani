from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator

SCHEMA_VERSION: Literal["1.0"] = "1.0"


class APIModel(BaseModel):
    model_config = ConfigDict(extra="forbid")


class BBox(APIModel):
    x1: float = Field(ge=0.0, le=1.0)
    y1: float = Field(ge=0.0, le=1.0)
    x2: float = Field(ge=0.0, le=1.0)
    y2: float = Field(ge=0.0, le=1.0)

    @model_validator(mode="after")
    def _validate_order(self) -> "BBox":
        if not self.x1 < self.x2:
            raise ValueError("x1 harus lebih kecil dari x2")
        if not self.y1 < self.y2:
            raise ValueError("y1 harus lebih kecil dari y2")
        return self


class Detection(APIModel):
    label: str = Field(min_length=1)
    class_id: int = Field(ge=0)
    class_known: bool
    confidence: float = Field(ge=0.0, le=1.0)
    bbox: BBox


class ImageInfo(APIModel):
    width: int = Field(gt=0)
    height: int = Field(gt=0)


class PredictResponse(APIModel):
    schema_version: Literal["1.0"] = SCHEMA_VERSION
    request_id: str = Field(min_length=1)
    model_version: str = Field(min_length=1)
    model_status: str = Field(min_length=1)
    image: ImageInfo
    detections: list[Detection]
    count: int = Field(ge=0)
    latency_ms: int = Field(ge=0)

    @model_validator(mode="after")
    def _validate_count(self) -> "PredictResponse":
        if self.count != len(self.detections):
            raise ValueError("count harus sama dengan jumlah detections")
        return self


class HealthResponse(APIModel):
    schema_version: Literal["1.0"] = SCHEMA_VERSION
    status: Literal["ok", "error"]
    ready: bool
    model_version: str = Field(min_length=1)
    model_status: str = Field(min_length=1)
    imgsz: int = Field(gt=0)
    device: str = Field(min_length=1)
    classes: list[str]
    uptime_s: float = Field(ge=0.0)


class ErrorBody(APIModel):
    code: str = Field(min_length=1)
    message: str = Field(min_length=1)
    request_id: str = Field(min_length=1)


class ErrorResponse(APIModel):
    schema_version: Literal["1.0"] = SCHEMA_VERSION
    error: ErrorBody
