import io
import os
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from PIL import Image

MODEL = Path(__file__).resolve().parents[1] / "models" / "best.onnx"
pytestmark = pytest.mark.skipif(
    not MODEL.exists(), reason="models/best.onnx belum ada"
)

os.environ.setdefault("PEST_MODEL_PATH", str(MODEL))

from app.main import app  # noqa: E402


@pytest.fixture(scope="module")
def client():
    with TestClient(app) as test_client:
        yield test_client


def _jpeg(color=(114, 114, 114), size=(320, 320)) -> bytes:
    buffer = io.BytesIO()
    Image.new("RGB", size, color).save(buffer, format="JPEG")
    return buffer.getvalue()


def test_health(client):
    response = client.get("/health")
    assert response.status_code == 200
    body = response.json()
    assert body["ready"] is True
    assert len(body["classes"]) == 12


def test_predict_blank_image(client):
    response = client.post(
        "/predict", files={"file": ("blank.jpg", _jpeg(), "image/jpeg")}
    )
    assert response.status_code == 200
    body = response.json()
    assert body["count"] == len(body["detections"])
    for detection in body["detections"]:
        bbox = detection["bbox"]
        assert 0.0 <= bbox["x1"] <= bbox["x2"] <= 1.0
        assert 0.0 <= bbox["y1"] <= bbox["y2"] <= 1.0


def test_rejects_non_image(client):
    response = client.post(
        "/predict", files={"file": ("note.txt", b"bukan gambar", "text/plain")}
    )
    assert response.status_code == 400
    assert response.json()["error"]["code"] == "INVALID_FILE_TYPE"


def test_rejects_oversized(client):
    payload = b"x" * (9 * 1024 * 1024)
    response = client.post(
        "/predict", files={"file": ("big.jpg", payload, "image/jpeg")}
    )
    assert response.status_code == 413


def test_rejects_corrupt(client):
    payload = b"\xff\xd8\xff" + b"rusak" * 100
    response = client.post(
        "/predict", files={"file": ("corrupt.jpg", payload, "image/jpeg")}
    )
    assert response.status_code == 422