from __future__ import annotations

import io

import pytest
from PIL import Image

from app.validation import InputError, decode_image


def _decode(data: bytes, **overrides):
    values = {
        "max_image_mb": 8,
        "max_dimension": 8000,
        "max_image_pixels": 25_000_000,
    }
    values.update(overrides)
    return decode_image(data, **values)


def _image_bytes(
    size: tuple[int, int] = (100, 100),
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


def test_rejects_empty() -> None:
    with pytest.raises(InputError) as exc:
        _decode(b"")
    assert exc.value.code == "EMPTY_FILE"
    assert exc.value.status_code == 400


def test_rejects_unknown_magic() -> None:
    with pytest.raises(InputError) as exc:
        _decode(b"GIF89a" + b"\x00" * 20)
    assert exc.value.code == "INVALID_FILE_TYPE"
    assert exc.value.status_code == 400


def test_rejects_oversized_payload() -> None:
    with pytest.raises(InputError) as exc:
        _decode(b"x" * (1 * 1024 * 1024 + 1), max_image_mb=1)
    assert exc.value.code == "FILE_TOO_LARGE"
    assert exc.value.status_code == 413


def test_rejects_dimension_limit() -> None:
    with pytest.raises(InputError) as exc:
        _decode(_image_bytes((100, 100), fmt="PNG"), max_dimension=10)
    assert exc.value.code == "IMAGE_TOO_LARGE"
    assert exc.value.status_code == 422


def test_rejects_pixel_limit() -> None:
    with pytest.raises(InputError) as exc:
        _decode(_image_bytes((100, 100), fmt="PNG"), max_image_pixels=100)
    assert exc.value.code == "IMAGE_TOO_LARGE"
    assert exc.value.status_code == 422


def test_rejects_corrupt_jpeg() -> None:
    with pytest.raises(InputError) as exc:
        _decode(b"\xff\xd8\xffnot-a-jpeg")
    assert exc.value.code == "UNDECODABLE_IMAGE"
    assert exc.value.status_code == 422


def test_decode_returns_rgb() -> None:
    image = _decode(_image_bytes((40, 30)))
    try:
        assert image.mode == "RGB"
        assert image.size == (40, 30)
    finally:
        image.close()


def test_decode_applies_exif_orientation() -> None:
    image = _decode(_image_bytes((100, 50), exif_orientation=6))
    try:
        assert image.size == (50, 100)
    finally:
        image.close()


def test_decode_converts_rgba() -> None:
    image = _decode(
        _image_bytes((20, 20), fmt="PNG", mode="RGBA", color=(1, 2, 3, 4))
    )
    try:
        assert image.mode == "RGB"
    finally:
        image.close()


def test_decode_converts_grayscale() -> None:
    image = _decode(_image_bytes((10, 10), fmt="PNG", mode="L", color=100))
    try:
        assert image.mode == "RGB"
    finally:
        image.close()


def test_rejects_format_payload_mismatch() -> None:
    # JPEG magic bytes but invalid JPEG payload.
    with pytest.raises(InputError) as exc:
        _decode(b"\xff\xd8\xff" + b"RIFF\x00\x00\x00\x00WEBP" + b"\x00" * 20)
    assert exc.value.code == "UNDECODABLE_IMAGE"
