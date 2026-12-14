from __future__ import annotations

import io
import os
from collections.abc import Callable, Iterator
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from PIL import Image

APP_DIR = Path(__file__).resolve().parents[1]
DEFAULT_MODEL = APP_DIR / "models" / "best.onnx"


def _resolve_model_path() -> Path:
    raw = os.getenv("PEST_MODEL_PATH")
    path = Path(raw) if raw else DEFAULT_MODEL
    return path if path.is_absolute() else (APP_DIR / path).resolve()


MODEL_PATH = _resolve_model_path()
os.environ.setdefault("PEST_MODEL_PATH", str(MODEL_PATH))
os.environ.setdefault("PEST_MODEL_VERSION", "1.0.0")
os.environ.setdefault("PEST_MODEL_STATUS", "provisional")
os.environ.setdefault("PEST_DEVICE", "cpu")

SAMPLE_CANDIDATES = [
    APP_DIR / "test" / "fixtures" / "wasp.jpg",
    APP_DIR.parent / "ml" / "field-test" / "external" / "images" / "pos_11_wasps.jpeg",
]


@pytest.fixture(scope="session")
def api_client() -> Iterator[TestClient]:
    if not MODEL_PATH.is_file():
        pytest.skip(
            f"Model tidak ditemukan: {MODEL_PATH}. "
            "Salin best.onnx ke inference/models/ atau set PEST_MODEL_PATH."
        )

    from app.main import app

    with TestClient(app) as client:
        yield client


@pytest.fixture
def image_factory() -> Callable[..., bytes]:
    def _make(
        size: tuple[int, int] = (320, 320),
        *,
        fmt: str = "JPEG",
        mode: str = "RGB",
        color: tuple[int, ...] | str = (114, 114, 114),
        exif_orientation: int | None = None,
    ) -> bytes:
        image = Image.new(mode, size, color)
        save_kwargs: dict[str, object] = {}
        if exif_orientation is not None:
            exif = Image.Exif()
            exif[274] = exif_orientation
            save_kwargs["exif"] = exif

        buffer = io.BytesIO()
        image.save(buffer, format=fmt, **save_kwargs)
        return buffer.getvalue()

    return _make


@pytest.fixture(scope="session")
def sample_image_bytes() -> bytes:
    for path in SAMPLE_CANDIDATES:
        if path.is_file():
            return path.read_bytes()
    pytest.skip(
        "Sample image tidak ditemukan. Buat test/fixtures/wasp.jpg "
        "atau sediakan ml/field-test/external/images/pos_11_wasps.jpeg."
    )
