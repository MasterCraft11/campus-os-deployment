"""OpenCV YuNet + SFace CPU inference wrapper with model SHA-256 verification."""

from __future__ import annotations

import base64
import threading
from dataclasses import dataclass

import cv2
import numpy as np

from config import (
    DETECTION_NMS_THRESHOLD,
    DETECTION_SCORE_THRESHOLD,
    DETECTION_TOP_K,
    EMBEDDING_DIMENSIONS,
    LIKELY_SIMILARITY_THRESHOLD,
    MODEL_SPECS,
    NEEDS_REVIEW_SIMILARITY_THRESHOLD,
    verify_model_hashes,
)
from matching import (
    BoundingBox,
    FaceDetection,
    GalleryEntry,
    MatchedFace,
    match_frame_faces,
)


class FaceEmbeddingError(Exception):
    """Domain error for enrolment/analysis face-count failures."""

    def __init__(self, message: str, code: str, status_code: int = 422):
        super().__init__(message)
        self.message = message
        self.code = code
        self.status_code = status_code


@dataclass(frozen=True)
class EmbedResult:
    bbox: BoundingBox
    confidence: float
    embedding: list[float]
    model_name: str
    model_version: str
    image_width: int
    image_height: int


@dataclass(frozen=True)
class AnalyzeFaceOutput:
    match: MatchedFace
    detection_confidence: float
    crop_base64: str
    crop_mime: str = "image/jpeg"


def _encode_padded_face_crop(
    image_bgr: np.ndarray,
    bbox: BoundingBox,
    padding_ratio: float = 0.18,
    max_side: int = 240,
) -> str:
    """Return a clean JPEG base64 crop around the detected face without writing to disk."""
    img_h, img_w = image_bgr.shape[:2]
    pad_w = bbox.width * padding_ratio
    pad_h = bbox.height * padding_ratio

    x1 = max(0, int(round(bbox.x - pad_w)))
    y1 = max(0, int(round(bbox.y - pad_h)))
    x2 = min(img_w, int(round(bbox.x + bbox.width + pad_w)))
    y2 = min(img_h, int(round(bbox.y + bbox.height + pad_h)))

    if x2 <= x1 or y2 <= y1:
        x1, y1, x2, y2 = 0, 0, min(img_w, 64), min(img_h, 64)

    crop = image_bgr[y1:y2, x1:x2]
    crop_h, crop_w = crop.shape[:2]
    longest = max(crop_h, crop_w)
    if longest > max_side and longest > 0:
        scale = max_side / float(longest)
        crop = cv2.resize(
            crop,
            (max(1, int(round(crop_w * scale))), max(1, int(round(crop_h * scale)))),
            interpolation=cv2.INTER_AREA,
        )

    ok, encoded = cv2.imencode(".jpg", crop, [int(cv2.IMWRITE_JPEG_QUALITY), 85])
    if not ok:
        raise RuntimeError("Failed to JPEG-encode face crop.")
    return base64.b64encode(encoded.tobytes()).decode("ascii")


def _normalize_embedding(vec: np.ndarray) -> list[float]:
    flat = vec.astype(np.float32).reshape(-1)
    norm = float(np.linalg.norm(flat))
    if norm > 0.0:
        flat = flat / norm
    if flat.shape[0] != EMBEDDING_DIMENSIONS:
        raise RuntimeError(
            f"Unexpected SFace embedding dimension {flat.shape[0]} (expected {EMBEDDING_DIMENSIONS})."
        )
    return [float(x) for x in flat.tolist()]


class OpenCVFaceEngine:
    """Thread-safe CPU inference engine wrapping OpenCV FaceDetectorYN & FaceRecognizerSF."""

    def __init__(self) -> None:
        self.verified_hashes = verify_model_hashes()
        yunet_spec = next(spec for spec in MODEL_SPECS if spec.role == "detector")
        sface_spec = next(spec for spec in MODEL_SPECS if spec.role == "recognizer")

        self.detector = cv2.FaceDetectorYN.create(
            model=str(yunet_spec.path),
            config="",
            input_size=(320, 320),
            score_threshold=DETECTION_SCORE_THRESHOLD,
            nms_threshold=DETECTION_NMS_THRESHOLD,
            top_k=DETECTION_TOP_K,
            backend_id=cv2.dnn.DNN_BACKEND_OPENCV,
            target_id=cv2.dnn.DNN_TARGET_CPU,
        )
        self.recognizer = cv2.FaceRecognizerSF.create(
            model=str(sface_spec.path),
            config="",
            backend_id=cv2.dnn.DNN_BACKEND_OPENCV,
            target_id=cv2.dnn.DNN_TARGET_CPU,
        )
        self.recognizer_name = sface_spec.model_name
        self.recognizer_version = sface_spec.model_version
        self._lock = threading.Lock()

    def _detect_and_extract(
        self, image_bgr: np.ndarray
    ) -> list[tuple[BoundingBox, float, tuple[float, ...]]]:
        img_h, img_w = image_bgr.shape[:2]
        with self._lock:
            self.detector.setInputSize((img_w, img_h))
            _, raw_faces = self.detector.detect(image_bgr)
            if raw_faces is None or len(raw_faces) == 0:
                return []

            results: list[tuple[BoundingBox, float, tuple[float, ...]]] = []
            for row in raw_faces:
                x = float(max(0.0, row[0]))
                y = float(max(0.0, row[1]))
                w = float(max(1.0, min(row[2], img_w - x)))
                h = float(max(1.0, min(row[3], img_h - y)))
                conf = float(row[14]) if len(row) > 14 else 1.0

                aligned = self.recognizer.alignCrop(image_bgr, row)
                feature = self.recognizer.feature(aligned)
                embedding = tuple(_normalize_embedding(feature))
                results.append((BoundingBox(x=x, y=y, width=w, height=h), conf, embedding))
            return results

    def embed_single_face(self, image_bgr: np.ndarray) -> EmbedResult:
        """Extract one 128-D embedding for admin face enrolment; reject 0 or >1 faces."""
        img_h, img_w = image_bgr.shape[:2]
        detected = self._detect_and_extract(image_bgr)
        if len(detected) == 0:
            raise FaceEmbeddingError(
                "No face detected in the reference image.",
                code="NO_FACE_DETECTED",
                status_code=422,
            )
        if len(detected) > 1:
            raise FaceEmbeddingError(
                f"Expected exactly 1 face for enrolment, but detected {len(detected)} faces.",
                code="MULTIPLE_FACES_DETECTED",
                status_code=422,
            )

        bbox, conf, embedding = detected[0]
        return EmbedResult(
            bbox=bbox,
            confidence=conf,
            embedding=list(embedding),
            model_name=self.recognizer_name,
            model_version=self.recognizer_version,
            image_width=int(img_w),
            image_height=int(img_h),
        )

    def analyze_frame(
        self,
        image_bgr: np.ndarray,
        gallery: list[GalleryEntry],
        frame_index: int = 0,
        likely_threshold: float = LIKELY_SIMILARITY_THRESHOLD,
        review_threshold: float = NEEDS_REVIEW_SIMILARITY_THRESHOLD,
    ) -> list[AnalyzeFaceOutput]:
        """Detect all faces in a classroom photo, match against gallery, and return base64 crops."""
        extracted = self._detect_and_extract(image_bgr)
        if not extracted:
            return []

        detections = [
            FaceDetection(bbox=bbox, embedding=emb, detection_confidence=conf)
            for bbox, conf, emb in extracted
        ]
        matches = match_frame_faces(
            detections=detections,
            gallery=gallery,
            likely_threshold=likely_threshold,
            review_threshold=review_threshold,
            frame_index=frame_index,
        )

        outputs: list[AnalyzeFaceOutput] = []
        for idx, match in enumerate(matches):
            _, conf, _ = extracted[idx]
            crop_b64 = _encode_padded_face_crop(image_bgr, match.bbox)
            outputs.append(
                AnalyzeFaceOutput(
                    match=match,
                    detection_confidence=conf,
                    crop_base64=crop_b64,
                )
            )
        return outputs
