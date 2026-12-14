import math
import pytest

from matching import (
    BoundingBox,
    FaceDetection,
    GalleryEntry,
    MatchedFace,
    classify_similarity,
    cosine_similarity,
    deduplicate_across_frames,
    match_face_against_gallery,
    match_frame_faces,
)


def _unit_vec(index: int, dim: int = 8) -> tuple[float, ...]:
    vec = [0.0] * dim
    vec[index] = 1.0
    return tuple(vec)


def test_cosine_similarity_identities_and_validation():
    a = [1.0, 0.0, 0.0]
    assert cosine_similarity(a, a) == pytest.approx(1.0)
    assert cosine_similarity(a, [0.0, 1.0, 0.0]) == pytest.approx(0.0)
    assert cosine_similarity(a, [-1.0, 0.0, 0.0]) == pytest.approx(-1.0)

    with pytest.raises(ValueError):
        cosine_similarity([], [])
    with pytest.raises(ValueError):
        cosine_similarity([1.0, 0.0], [1.0])
    with pytest.raises(ValueError):
        cosine_similarity([math.nan, 0.0], [1.0, 0.0])


def test_classify_similarity_buckets():
    assert classify_similarity(0.42, likely_threshold=0.42, review_threshold=0.30) == "LIKELY"
    assert classify_similarity(0.35, likely_threshold=0.42, review_threshold=0.30) == "NEEDS_REVIEW"
    assert classify_similarity(0.299, likely_threshold=0.42, review_threshold=0.30) == "UNKNOWN"

    with pytest.raises(ValueError):
        classify_similarity(0.5, likely_threshold=0.2, review_threshold=0.4)


def test_match_face_against_gallery_empty_and_unknown():
    student_id, score, bucket = match_face_against_gallery(
        _unit_vec(0), gallery=[], likely_threshold=0.42, review_threshold=0.30
    )
    assert student_id is None
    assert score == 0.0
    assert bucket == "UNKNOWN"

    gallery = [GalleryEntry(student_id="stu_1", embedding=_unit_vec(1))]
    student_id, score, bucket = match_face_against_gallery(
        _unit_vec(0), gallery=gallery, likely_threshold=0.42, review_threshold=0.30
    )
    assert student_id is None
    assert score == pytest.approx(0.0)
    assert bucket == "UNKNOWN"


def test_same_frame_duplicate_student_flagged_for_review():
    gallery = [GalleryEntry(student_id="stu_1", embedding=(1.0, 0.0, 0.0, 0.0))]
    detections = [
        # Strong match to stu_1
        FaceDetection(
            bbox=BoundingBox(10, 10, 50, 50),
            embedding=(0.98, 0.2, 0.0, 0.0),
        ),
        # Second face in same frame also closest to stu_1 and above likely threshold
        FaceDetection(
            bbox=BoundingBox(100, 10, 50, 50),
            embedding=(0.60, 0.8, 0.0, 0.0),
        ),
    ]

    results = match_frame_faces(
        detections, gallery, likely_threshold=0.42, review_threshold=0.30, frame_index=0
    )
    assert len(results) == 2
    assert results[0].student_id == "stu_1"
    assert results[0].status == "LIKELY"
    assert results[0].flagged_for_review is True
    assert results[0].review_reason == "DUPLICATE_STUDENT_IN_FRAME"

    # Secondary face in the same frame cannot also hold LIKELY
    assert results[1].student_id == "stu_1"
    assert results[1].status == "NEEDS_REVIEW"
    assert results[1].flagged_for_review is True
    assert results[1].review_reason == "DUPLICATE_STUDENT_IN_FRAME"


def test_deduplicate_across_frames_keeps_best_score_per_student():
    matches = [
        MatchedFace(
            bbox=BoundingBox(0, 0, 20, 20),
            student_id="stu_1",
            similarity=0.38,
            status="NEEDS_REVIEW",
            frame_index=0,
        ),
        MatchedFace(
            bbox=BoundingBox(5, 5, 25, 25),
            student_id="stu_1",
            similarity=0.71,
            status="LIKELY",
            frame_index=1,
        ),
        MatchedFace(
            bbox=BoundingBox(40, 40, 20, 20),
            student_id="stu_2",
            similarity=0.55,
            status="LIKELY",
            frame_index=1,
        ),
        MatchedFace(
            bbox=BoundingBox(80, 80, 20, 20),
            student_id=None,
            similarity=0.12,
            status="UNKNOWN",
            frame_index=0,
        ),
    ]

    deduped = deduplicate_across_frames(matches)
    by_student = {m.student_id: m for m in deduped if m.student_id is not None}
    unknowns = [m for m in deduped if m.student_id is None]

    assert len(by_student) == 2
    assert by_student["stu_1"].similarity == pytest.approx(0.71)
    assert by_student["stu_1"].status == "LIKELY"
    assert by_student["stu_1"].frame_index == 1
    assert by_student["stu_2"].similarity == pytest.approx(0.55)
    assert len(unknowns) == 1
