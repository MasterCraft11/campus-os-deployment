"""Pure face-embedding matching, bucketing, and deduplication logic.

Kept independent of OpenCV and FastAPI so threshold logic can be unit-tested
deterministically with pytest.
"""

from __future__ import annotations

import math
from dataclasses import dataclass
from typing import Literal, Sequence

CandidateBucket = Literal["LIKELY", "NEEDS_REVIEW", "UNKNOWN"]


@dataclass(frozen=True)
class BoundingBox:
    x: float
    y: float
    width: float
    height: float


@dataclass(frozen=True)
class GalleryEntry:
    student_id: str
    embedding: tuple[float, ...]


@dataclass(frozen=True)
class FaceDetection:
    bbox: BoundingBox
    embedding: tuple[float, ...]
    detection_confidence: float = 1.0


@dataclass(frozen=True)
class MatchedFace:
    bbox: BoundingBox
    student_id: str | None
    similarity: float
    status: CandidateBucket
    flagged_for_review: bool = False
    review_reason: str | None = None
    frame_index: int = 0


def cosine_similarity(vec_a: Sequence[float], vec_b: Sequence[float]) -> float:
    """Compute cosine similarity in [-1.0, 1.0] between two equal-length vectors."""
    if not vec_a or len(vec_a) != len(vec_b):
        raise ValueError("Embeddings must be non-empty vectors of equal length.")

    dot = 0.0
    norm_a = 0.0
    norm_b = 0.0
    for a, b in zip(vec_a, vec_b):
        if not (math.isfinite(a) and math.isfinite(b)):
            raise ValueError("Embedding contains non-finite value.")
        dot += a * b
        norm_a += a * a
        norm_b += b * b

    if norm_a <= 0.0 or norm_b <= 0.0:
        return 0.0

    score = dot / (math.sqrt(norm_a) * math.sqrt(norm_b))
    return max(-1.0, min(1.0, score))


def classify_similarity(
    similarity: float,
    likely_threshold: float,
    review_threshold: float,
) -> CandidateBucket:
    """Map a similarity score onto LIKELY / NEEDS_REVIEW / UNKNOWN."""
    if review_threshold > likely_threshold:
        raise ValueError("review_threshold cannot exceed likely_threshold.")
    if similarity >= likely_threshold:
        return "LIKELY"
    if similarity >= review_threshold:
        return "NEEDS_REVIEW"
    return "UNKNOWN"


def match_face_against_gallery(
    embedding: Sequence[float],
    gallery: Sequence[GalleryEntry],
    likely_threshold: float,
    review_threshold: float,
) -> tuple[str | None, float, CandidateBucket]:
    """Return (best_student_id_or_None, best_similarity, bucket)."""
    if not gallery:
        return None, 0.0, "UNKNOWN"

    best_student_id: str | None = None
    best_similarity = -1.0

    for entry in gallery:
        score = cosine_similarity(embedding, entry.embedding)
        if score > best_similarity:
            best_similarity = score
            best_student_id = entry.student_id

    bucket = classify_similarity(best_similarity, likely_threshold, review_threshold)
    if bucket == "UNKNOWN":
        return None, best_similarity, "UNKNOWN"
    return best_student_id, best_similarity, bucket


def match_frame_faces(
    detections: Sequence[FaceDetection],
    gallery: Sequence[GalleryEntry],
    likely_threshold: float,
    review_threshold: float,
    frame_index: int = 0,
) -> list[MatchedFace]:
    """Match all faces detected in a single frame and enforce same-frame collision rules.

    Rule: Two faces in the same frame cannot both stay assigned to the same student
    without being flagged for review. When a collision occurs, every colliding face
    is flagged for review and at most the highest-scoring face may retain LIKELY; all
    lower-scoring colliding faces are forced to NEEDS_REVIEW.
    """
    preliminary: list[MatchedFace] = []
    for det in detections:
        student_id, similarity, bucket = match_face_against_gallery(
            det.embedding,
            gallery,
            likely_threshold=likely_threshold,
            review_threshold=review_threshold,
        )
        preliminary.append(
            MatchedFace(
                bbox=det.bbox,
                student_id=student_id,
                similarity=similarity,
                status=bucket,
                flagged_for_review=False,
                review_reason=None,
                frame_index=frame_index,
            )
        )

    # Group indices by matched student_id to check same-frame duplicate assignments.
    indices_by_student: dict[str, list[int]] = {}
    for idx, match in enumerate(preliminary):
        if match.student_id is not None:
            indices_by_student.setdefault(match.student_id, []).append(idx)

    for student_id, idxs in indices_by_student.items():
        if len(idxs) < 2:
            continue
        sorted_idxs = sorted(idxs, key=lambda i: preliminary[i].similarity, reverse=True)
        for rank, idx in enumerate(sorted_idxs):
            current = preliminary[idx]
            new_status: CandidateBucket = (
                current.status if rank == 0 else "NEEDS_REVIEW"
            )
            preliminary[idx] = MatchedFace(
                bbox=current.bbox,
                student_id=current.student_id,
                similarity=current.similarity,
                status=new_status,
                flagged_for_review=True,
                review_reason="DUPLICATE_STUDENT_IN_FRAME",
                frame_index=current.frame_index,
            )

    return preliminary


def deduplicate_across_frames(
    matches: Sequence[MatchedFace],
) -> list[MatchedFace]:
    """Keep the highest-similarity match per student across frames; preserve UNKNOWN faces."""
    best_by_student: dict[str, MatchedFace] = {}
    unknown_faces: list[MatchedFace] = []

    for item in matches:
        if item.student_id is None:
            unknown_faces.append(item)
            continue
        existing = best_by_student.get(item.student_id)
        if existing is None or item.similarity > existing.similarity:
            best_by_student[item.student_id] = item

    # Sort deduplicated student matches by similarity descending for deterministic output.
    deduped = sorted(
        best_by_student.values(),
        key=lambda m: m.similarity,
        reverse=True,
    )
    return deduped + unknown_faces
