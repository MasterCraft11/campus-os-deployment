"""Threshold evaluation script for OpenCV YuNet + SFace on consented labelled photos.

Expected dataset structure inside --data-dir:
  gallery/<student_id>/*.jpg|png|webp   (1+ single-face reference images per student)
  probes/<student_id>/*.jpg|png|webp    (labelled single-face probes, or _unknown/ for impostors)

Prints false-match and missed-match counts across candidate similarity thresholds
without claiming or persisting any hard-coded accuracy numbers.
"""

from __future__ import annotations

import argparse
from pathlib import Path

from engine import FaceEmbeddingError, OpenCVFaceEngine
from matching import GalleryEntry, match_face_against_gallery
from validation import UploadValidationError, decode_validated_image

IMAGE_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp"}
DEFAULT_THRESHOLDS = [0.25, 0.30, 0.35, 0.40, 0.45, 0.50, 0.55]


def _iter_images(directory: Path) -> list[Path]:
    if not directory.is_dir():
        return []
    return sorted(
        p for p in directory.iterdir() if p.is_file() and p.suffix.lower() in IMAGE_EXTENSIONS
    )


def evaluate_dataset(data_dir: Path, thresholds: list[float]) -> None:
    engine = OpenCVFaceEngine()
    gallery_dir = data_dir / "gallery"
    probes_dir = data_dir / "probes"

    if not gallery_dir.is_dir() or not probes_dir.is_dir():
        raise SystemExit(
            f"Expected '{gallery_dir}' and '{probes_dir}' directories inside '{data_dir}'."
        )

    gallery: list[GalleryEntry] = []
    for student_dir in sorted(p for p in gallery_dir.iterdir() if p.is_dir()):
        student_id = student_dir.name
        for img_path in _iter_images(student_dir):
            try:
                image_bgr, *_ = decode_validated_image(img_path.read_bytes())
                res = engine.embed_single_face(image_bgr)
                gallery.append(GalleryEntry(student_id=student_id, embedding=tuple(res.embedding)))
            except (UploadValidationError, FaceEmbeddingError) as exc:
                print(f"[SKIP gallery] {img_path}: {exc.message}")

    probes: list[tuple[str | None, list[float], Path]] = []
    for label_dir in sorted(p for p in probes_dir.iterdir() if p.is_dir()):
        expected_id = None if label_dir.name.lower() in {"_unknown", "unknown"} else label_dir.name
        for img_path in _iter_images(label_dir):
            try:
                image_bgr, *_ = decode_validated_image(img_path.read_bytes())
                res = engine.embed_single_face(image_bgr)
                probes.append((expected_id, res.embedding, img_path))
            except (UploadValidationError, FaceEmbeddingError) as exc:
                print(f"[SKIP probe]   {img_path}: {exc.message}")

    print(f"\nLoaded {len(gallery)} gallery embeddings and {len(probes)} labelled probes.")
    if not gallery or not probes:
        raise SystemExit("Insufficient gallery or probe images to evaluate.")

    print("\nThreshold | True Matches | False Matches | Missed Matches | Total Probes")
    print("----------+--------------+---------------+----------------+-------------")
    for thresh in thresholds:
        true_matches = 0
        false_matches = 0
        missed_matches = 0
        for expected_id, emb, _ in probes:
            pred_id, _score, _bucket = match_face_against_gallery(
                emb,
                gallery,
                likely_threshold=thresh,
                review_threshold=thresh,
            )
            if expected_id is None:
                if pred_id is not None:
                    false_matches += 1
            else:
                if pred_id == expected_id:
                    true_matches += 1
                elif pred_id is None:
                    missed_matches += 1
                else:
                    false_matches += 1
        print(
            f"{thresh:9.2f} | {true_matches:12d} | {false_matches:13d} | "
            f"{missed_matches:14d} | {len(probes):12d}"
        )


def main() -> None:
    parser = argparse.ArgumentParser(description="Evaluate SFace thresholds on labelled face images.")
    parser.add_argument("--data-dir", type=Path, required=True, help="Folder containing gallery/ and probes/")
    parser.add_argument(
        "--thresholds",
        type=float,
        nargs="+",
        default=DEFAULT_THRESHOLDS,
        help="Cosine similarity thresholds to sweep",
    )
    args = parser.parse_args()
    evaluate_dataset(args.data_dir, args.thresholds)


if __name__ == "__main__":
    main()
