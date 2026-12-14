from __future__ import annotations

import io

from PIL import Image, ImageOps, UnidentifiedImageError


class InputError(Exception):
    def __init__(self, status_code: int, code: str, message: str) -> None:
        super().__init__(message)
        self.status_code = status_code
        self.code = code
        self.message = message


def _detect_type(data: bytes) -> str | None:
    if data.startswith(b"\xff\xd8\xff"):
        return "image/jpeg"
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image/png"
    if len(data) >= 12 and data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "image/webp"
    return None


def decode_image(data: bytes, *, max_image_mb: int, max_dimension: int) -> Image.Image:
    if not data:
        raise InputError(400, "EMPTY_FILE", "File kosong.")

    limit = max_image_mb * 1024 * 1024
    if len(data) > limit:
        raise InputError(
            413, "FILE_TOO_LARGE", f"Ukuran maksimal {max_image_mb} MB."
        )

    if _detect_type(data) is None:
        raise InputError(
            400, "INVALID_FILE_TYPE", "Hanya JPEG, PNG, atau WebP."
        )

    try:
        with Image.open(io.BytesIO(data)) as raw:
            width, height = raw.size
            if width > max_dimension or height > max_dimension:
                raise InputError(
                    422,
                    "IMAGE_TOO_LARGE",
                    f"Dimensi maksimal {max_dimension}px.",
                )
            image = ImageOps.exif_transpose(raw).convert("RGB")
    except InputError:
        raise
    except (UnidentifiedImageError, OSError, ValueError) as exc:
        raise InputError(
            422, "UNDECODABLE_IMAGE", "Gambar tidak bisa dibaca."
        ) from exc

    return image