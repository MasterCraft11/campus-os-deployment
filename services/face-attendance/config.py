"""Configuration, verified model manifest, and UNTUNED thresholds for the face attendance service."""

from __future__ import annotations

import hashlib
import hmac
import os
from dataclasses import dataclass
from pathlib import Path

SERVICE_DIR = Path(__file__).resolve().parent
MODELS_DIR = Path(os.environ.get("FACE_MODELS_DIR", SERVICE_DIR / "models"))
REPO_ROOT = SERVICE_DIR.parent.parent

HOST = os.environ.get("FACE_SERVICE_HOST", "127.0.0.1")
PORT = int(os.environ.get("FACE_SERVICE_PORT", "8001"))

# ---------------------------------------------------------------------------
# Upload validation limits
# ---------------------------------------------------------------------------
MAX_UPLOAD_BYTES = 12 * 1024 * 1024  # 12 MB per image
MAX_IMAGE_WIDTH = 6000
MAX_IMAGE_HEIGHT = 6000
MAX_IMAGE_PIXELS = 24_000_000  # 24 MP cap against decompression bombs

# ---------------------------------------------------------------------------
# Threshold configuration (UNTUNED conservative placeholders)
# Do NOT report accuracy numbers from these defaults before running evaluate.py
# on consented volunteer classroom data.
# ---------------------------------------------------------------------------
THRESHOLD_STATUS = "UNTUNED"
EMBEDDING_DIMENSIONS = 128

DETECTION_SCORE_THRESHOLD = 0.60  # UNTUNED placeholder (YuNet face confidence)
DETECTION_NMS_THRESHOLD = 0.30    # UNTUNED placeholder (YuNet NMS IoU)
DETECTION_TOP_K = 5000

# OpenCV SFace cosine similarity range is [-1.0, 1.0]; OpenCV docs cite ~0.363 baseline.
# These placeholders are intentionally conservative until calibrated via evaluate.py.
LIKELY_SIMILARITY_THRESHOLD = 0.42        # UNTUNED placeholder
NEEDS_REVIEW_SIMILARITY_THRESHOLD = 0.30  # UNTUNED placeholder


@dataclass(frozen=True)
class ModelSpec:
    role: str
    model_name: str
    model_version: str
    filename: str
    source_url: str
    license_name: str
    size_bytes: int
    sha256: str

    @property
    def path(self) -> Path:
        return MODELS_DIR / self.filename


MODEL_SPECS: tuple[ModelSpec, ...] = (
    ModelSpec(
        role="detector",
        model_name="opencv_yunet",
        model_version="2023mar",
        filename="face_detection_yunet_2023mar.onnx",
        source_url="https://github.com/opencv/opencv_zoo/raw/main/models/face_detection_yunet/face_detection_yunet_2023mar.onnx",
        license_name="MIT License",
        size_bytes=232589,
        sha256="8f2383e4dd3cfbb4553ea8718107fc0423210dc964f9f4280604804ed2552fa4",
    ),
    ModelSpec(
        role="recognizer",
        model_name="opencv_sface",
        model_version="2021dec",
        filename="face_recognition_sface_2021dec.onnx",
        source_url="https://github.com/opencv/opencv_zoo/raw/main/models/face_recognition_sface/face_recognition_sface_2021dec.onnx",
        license_name="Apache License 2.0",
        size_bytes=38696353,
        sha256="0ba9fbfa01b5270c96627c4ef784da859931e02f04419c829e83484087c34e79",
    ),
)


class ModelIntegrityError(RuntimeError):
    """Raised when a model file is missing or fails SHA-256 verification."""


def compute_file_sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        while chunk := handle.read(65536):
            digest.update(chunk)
    return digest.hexdigest().lower()


def verify_model_hashes(models_dir: Path | None = None) -> dict[str, str]:
    """Verify every required ONNX file exists and matches its recorded SHA-256."""
    base_dir = models_dir or MODELS_DIR
    verified: dict[str, str] = {}
    for spec in MODEL_SPECS:
        file_path = base_dir / spec.filename
        if not file_path.is_file():
            raise ModelIntegrityError(
                f"Required model '{spec.filename}' not found in {base_dir}."
            )
        actual_hash = compute_file_sha256(file_path)
        if not hmac.compare_digest(actual_hash, spec.sha256.lower()):
            raise ModelIntegrityError(
                f"SHA-256 verification failed for '{spec.filename}': "
                f"expected {spec.sha256.lower()}, got {actual_hash}."
            )
        verified[spec.filename] = actual_hash
    return verified


def get_service_token() -> str:
    """Return FACE_SERVICE_TOKEN from environment (or empty string if unset)."""
    return os.environ.get("FACE_SERVICE_TOKEN", "").strip()


def load_root_env_if_needed() -> None:
    """Populate missing env vars from repo root .env when launched directly."""
    if get_service_token():
        return
    env_file = REPO_ROOT / ".env"
    if not env_file.is_file():
        return
    for raw_line in env_file.read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, val = line.split("=", 1)
        key = key.strip()
        val = val.strip().strip('"').strip("'")
        if key == "FACE_SERVICE_TOKEN" and key not in os.environ and val:
            os.environ[key] = val


def get_threshold_summary() -> dict[str, object]:
    return {
        "status": THRESHOLD_STATUS,
        "detectionScoreThreshold": DETECTION_SCORE_THRESHOLD,
        "detectionNmsThreshold": DETECTION_NMS_THRESHOLD,
        "likelySimilarityThreshold": LIKELY_SIMILARITY_THRESHOLD,
        "needsReviewSimilarityThreshold": NEEDS_REVIEW_SIMILARITY_THRESHOLD,
    }
