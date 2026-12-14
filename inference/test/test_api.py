from __future__ import annotations

import re
from dataclasses import replace

import pytest

import app.main as main

pytestmark = pytest.mark.model

HEALTH_KEYS = {
    "schema_version",
    "status",
    "ready",
    "model_version",
    "model_status",
    "imgsz",
    "device",
    "classes",
    "uptime_s",
}
PREDICT_KEYS = {
    "schema_version",
    "request_id",
    "model_version",
    "model_status",
    "image",
    "detections",
    "count",
    "latency_ms",
}
DETECTION_KEYS = {
    "label",
    "class_id",
    "class_known",
    "confidence",
    "bbox",
}
BBOX_KEYS = {"x1", "y1", "x2", "y2"}
ERROR_KEYS = {"schema_version", "error"}
ERROR_BODY_KEYS = {"code", "message", "request_id"}


def _assert_error(response, status_code: int, code: str) -> None:
    assert response.status_code == status_code
    body = response.json()
    assert set(body) == ERROR_KEYS
    assert body["schema_version"] == "1.0"
    assert set(body["error"]) == ERROR_BODY_KEYS
    assert body["error"]["code"] == code
    assert body["error"]["request_id"] == response.headers["x-request-id"]


def test_health_contract(api_client) -> None:
    response = api_client.get("/health")

    assert response.status_code == 200
    body = response.json()
    assert set(body) == HEALTH_KEYS
    assert body["schema_version"] == "1.0"
    assert body["status"] == "ok"
    assert body["ready"] is True
    assert len(body["classes"]) == 12
    assert body["device"] == "cpu"


def test_predict_contract(api_client, sample_image_bytes: bytes) -> None:
    response = api_client.post(
        "/predict",
        files={"file": ("wasp.jpg", sample_image_bytes, "image/jpeg")},
    )

    assert response.status_code == 200
    body = response.json()
    assert set(body) == PREDICT_KEYS
    assert body["schema_version"] == "1.0"
    assert body["model_version"] == "1.0.0"
    assert body["model_status"] == "provisional"
    assert set(body["image"]) == {"width", "height"}
    assert body["count"] == len(body["detections"])
    assert body["request_id"] == response.headers["x-request-id"]
    assert any(item["label"] == "Wasps" for item in body["detections"])

    for detection in body["detections"]:
        assert set(detection) == DETECTION_KEYS
        assert set(detection["bbox"]) == BBOX_KEYS
        assert 0.0 <= detection["confidence"] <= 1.0
        bbox = detection["bbox"]
        assert 0.0 <= bbox["x1"] < bbox["x2"] <= 1.0
        assert 0.0 <= bbox["y1"] < bbox["y2"] <= 1.0


def test_request_id_is_echoed(api_client, image_factory) -> None:
    response = api_client.post(
        "/predict",
        files={"file": ("sample.jpg", image_factory(), "image/jpeg")},
        headers={"X-Request-ID": "test-request-123"},
    )

    assert response.status_code == 200
    assert response.json()["request_id"] == "test-request-123"
    assert response.headers["x-request-id"] == "test-request-123"


def test_invalid_request_id_is_replaced(api_client, image_factory) -> None:
    response = api_client.post(
        "/predict",
        files={"file": ("sample.jpg", image_factory(), "image/jpeg")},
        headers={"X-Request-ID": "invalid id with spaces"},
    )

    assert response.status_code == 200
    request_id = response.json()["request_id"]
    assert request_id != "invalid id with spaces"
    assert re.fullmatch(r"[0-9a-f]{32}", request_id)


def test_missing_file_uses_error_envelope(api_client) -> None:
    response = api_client.post("/predict")
    _assert_error(response, 422, "INVALID_REQUEST")


def test_rejects_non_image(api_client) -> None:
    response = api_client.post(
        "/predict",
        files={"file": ("note.txt", b"bukan gambar", "text/plain")},
    )
    _assert_error(response, 400, "INVALID_FILE_TYPE")


def test_rejects_empty_file(api_client) -> None:
    response = api_client.post(
        "/predict",
        files={"file": ("empty.jpg", b"", "image/jpeg")},
    )
    _assert_error(response, 400, "EMPTY_FILE")


def test_rejects_oversized(api_client) -> None:
    response = api_client.post(
        "/predict",
        files={"file": ("big.jpg", b"x" * (9 * 1024 * 1024), "image/jpeg")},
    )
    _assert_error(response, 413, "FILE_TOO_LARGE")


def test_rejects_corrupt(api_client) -> None:
    response = api_client.post(
        "/predict",
        files={
            "file": (
                "corrupt.jpg",
                b"\xff\xd8\xff" + b"rusak" * 100,
                "image/jpeg",
            )
        },
    )
    _assert_error(response, 422, "UNDECODABLE_IMAGE")


def test_rejects_dimension_limit(api_client, image_factory, monkeypatch) -> None:
    monkeypatch.setattr(
        main,
        "settings",
        replace(main.settings, max_dimension=10),
    )
    response = api_client.post(
        "/predict",
        files={"file": ("large.png", image_factory(fmt="PNG"), "image/png")},
    )
    _assert_error(response, 422, "IMAGE_TOO_LARGE")


def test_rejects_pixel_limit(api_client, image_factory, monkeypatch) -> None:
    monkeypatch.setattr(
        main,
        "settings",
        replace(main.settings, max_image_pixels=100),
    )
    response = api_client.post(
        "/predict",
        files={"file": ("large.png", image_factory(fmt="PNG"), "image/png")},
    )
    _assert_error(response, 422, "IMAGE_TOO_LARGE")


def test_not_found_uses_error_envelope(api_client) -> None:
    response = api_client.get("/does-not-exist")
    _assert_error(response, 404, "NOT_FOUND")


def test_method_not_allowed_uses_error_envelope(api_client) -> None:
    response = api_client.delete("/health")
    _assert_error(response, 405, "METHOD_NOT_ALLOWED")
