from __future__ import annotations

import io
import warnings

from PIL import Image, ImageOps, UnidentifiedImageError

_FORMAT_BY_MIME: dict[str, frozenset[str]] = {
    "image/jpeg": frozenset({"JPEG", "MPO"}),
    "image/png": frozenset({"PNG"}),
    "image/webp": frozenset({"WEBP"}),
}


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


def decode_image(
    data: bytes,
    *,
    max_image_mb: int,
    max_dimension: int,
    max_image_pixels: int,
) -> Image.Image:
    """Decode safely into an RGB Pillow image.

    Safety order:
    1. empty and size checks;
    2. magic-byte detection;
    3. format consistency check;
    4. dimension and pixel limits before full decode;
    5. EXIF orientation and RGB conversion.
    """

    if not data:
        raise InputError(400, "EMPTY_FILE", "File kosong.")

    limit = max_image_mb * 1024 * 1024
    if len(data) > limit:
        raise InputError(
            413,
            "FILE_TOO_LARGE",
            f"Ukuran maksimal {max_image_mb} MB.",
        )

    mime = _detect_type(data)
    if mime is None:
        raise InputError(
            400,
            "INVALID_FILE_TYPE",
            "Hanya JPEG, PNG, atau WebP.",
        )

    try:
        with warnings.catch_warnings():
            warnings.simplefilter("error", Image.DecompressionBombWarning)

            with Image.open(io.BytesIO(data)) as raw:
                if raw.format not in _FORMAT_BY_MIME[mime]:
                    raise InputError(
                        400,
                        "INVALID_FILE_TYPE",
                        "Format file tidak sesuai dengan isinya.",
                    )

                width, height = raw.size
                if width <= 0 or height <= 0:
                    raise InputError(
                        422,
                        "UNDECODABLE_IMAGE",
                        "Gambar tidak bisa dibaca.",
                    )

                if width > max_dimension or height > max_dimension:
                    raise InputError(
                        422,
                        "IMAGE_TOO_LARGE",
                        f"Dimensi maksimal {max_dimension}px.",
                    )

                if width * height > max_image_pixels:
                    raise InputError(
                        422,
                        "IMAGE_TOO_LARGE",
                        f"Jumlah pixel maksimal {max_image_pixels}.",
                    )

                image = ImageOps.exif_transpose(raw).convert("RGB")
                image.load()
    except InputError:
        raise
    except (Image.DecompressionBombError, Image.DecompressionBombWarning) as exc:
        raise InputError(
            422,
            "IMAGE_TOO_LARGE",
            "Gambar terlalu besar untuk didecode.",
        ) from exc
    except (UnidentifiedImageError, OSError, ValueError, SyntaxError) as exc:
        raise InputError(
            422,
            "UNDECODABLE_IMAGE",
            "Gambar tidak bisa dibaca.",
        ) from exc

    return image
