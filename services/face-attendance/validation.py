"""Upload byte, magic-header, and dimension validation for face attendance images."""

from __future__ import annotations

import cv2
import numpy as np

from config import (
    MAX_IMAGE_HEIGHT,
    MAX_IMAGE_PIXELS,
    MAX_IMAGE_WIDTH,
    MAX_UPLOAD_BYTES,
)


class UploadValidationError(Exception):
    """Raised when an uploaded image violates size, format, or dimension limits."""

    def __init__(self, message: str, code: str = "INVALID_UPLOAD", status_code: int = 400):
        super().__init__(message)
        self.message = message
        self.code = code
        self.status_code = status_code


def detect_image_mime(data: bytes) -> str | None:
    """Validate image file signature via magic bytes only (never trust filenames/Content-Type)."""
    if data.startswith(b"\xff\xd8\xff"):
        return "image/jpeg"
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image/png"
    if len(data) >= 12 and data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "image/webp"
    return None


def decode_validated_image(raw_bytes: bytes) -> tuple[np.ndarray, int, int, str]:
    """Validate raw upload bytes and decode into an in-memory BGR ndarray.

    No raw photo is written to disk. Temporary numpy views are explicitly cleared
    in a finally block.
    """
    if not raw_bytes:
        raise UploadValidationError("Uploaded file is empty.", code="EMPTY_FILE", status_code=400)

    if len(raw_bytes) > MAX_UPLOAD_BYTES:
        raise UploadValidationError(
            f"Uploaded file exceeds maximum allowed size of {MAX_UPLOAD_BYTES} bytes.",
            code="FILE_TOO_LARGE",
            status_code=413,
        )

    mime = detect_image_mime(raw_bytes)
    if mime is None:
        raise UploadValidationError(
            "Unsupported image format. Only JPEG, PNG, and WEBP are accepted.",
            code="UNSUPPORTED_MEDIA_TYPE",
            status_code=400,
        )

    buf = None
    try:
        buf = np.frombuffer(raw_bytes, dtype=np.uint8)
        image = cv2.imdecode(buf, cv2.IMREAD_COLOR)
    finally:
        # Release intermediate byte buffer reference immediately after decode.
        del buf

    if image is None or image.size == 0:
        raise UploadValidationError(
            "Unable to decode uploaded image.",
            code="CORRUPT_IMAGE",
            status_code=400,
        )

    height, width = image.shape[:2]
    if width <= 0 or height <= 0:
        raise UploadValidationError("Image has invalid dimensions.", code="INVALID_DIMENSIONS", status_code=400)

    if width > MAX_IMAGE_WIDTH or height > MAX_IMAGE_HEIGHT:
        raise UploadValidationError(
            f"Image dimensions ({width}x{height}) exceed {MAX_IMAGE_WIDTH}x{MAX_IMAGE_HEIGHT}.",
            code="DIMENSIONS_TOO_LARGE",
            status_code=400,
        )

    if width * height > MAX_IMAGE_PIXELS:
        raise UploadValidationError(
            f"Image pixel count exceeds maximum {MAX_IMAGE_PIXELS}.",
            code="PIXELS_TOO_LARGE",
            status_code=400,
        )

    return image, int(width), int(height), mime
