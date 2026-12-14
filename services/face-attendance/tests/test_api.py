import json
from pathlib import Path

import cv2
import numpy as np
import pytest
from fastapi.testclient import TestClient

from app import create_app
from config import MODEL_SPECS, ModelIntegrityError, verify_model_hashes
from engine import OpenCVFaceEngine


@pytest.fixture(scope="module")
def shared_engine():
    return OpenCVFaceEngine()


@pytest.fixture()
def client(monkeypatch, shared_engine):
    monkeypatch.setenv("FACE_SERVICE_TOKEN", "test-secret-token-123")
    app = create_app(engine_override=shared_engine)
    return TestClient(app)


def _blank_jpeg_bytes(width: int = 160, height: int = 160) -> bytes:
    img = np.zeros((height, width, 3), dtype=np.uint8)
    ok, buf = cv2.imencode(".jpg", img)
    assert ok
    return buf.tobytes()


def test_verify_model_hashes_succeeds_and_fails_on_tamper(tmp_path):
    verified = verify_model_hashes()
    assert set(verified.keys()) == {spec.filename for spec in MODEL_SPECS}

    # Copy valid detector, corrupt recognizer -> must raise ModelIntegrityError
    detector_bytes = MODEL_SPECS[0].path.read_bytes()
    (tmp_path / MODEL_SPECS[0].filename).write_bytes(detector_bytes)
    (tmp_path / MODEL_SPECS[1].filename).write_bytes(b"corrupted-onnx-weights")

    with pytest.raises(ModelIntegrityError):
        verify_model_hashes(models_dir=tmp_path)


def test_health_open_and_protected_routes_require_token(client):
    res = client.get("/health")
    assert res.status_code == 200
    body = res.json()
    assert body["status"] == "ok"
    assert body["device"] == "cpu"
    assert body["modelHashesVerified"] is True
    assert body["thresholdStatus"] == "UNTUNED"

    # Missing token -> 401
    res_no_token = client.post(
        "/embed",
        files={"file": ("test.jpg", _blank_jpeg_bytes(), "image/jpeg")},
    )
    assert res_no_token.status_code == 401

    # Wrong token -> 401
    res_bad_token = client.post(
        "/embed",
        headers={"X-Service-Token": "wrong-token"},
        files={"file": ("test.jpg", _blank_jpeg_bytes(), "image/jpeg")},
    )
    assert res_bad_token.status_code == 401

    # Wrong token on /analyze -> 401
    res_analyze_bad = client.post(
        "/analyze",
        headers={"X-Service-Token": "wrong-token"},
        files={"file": ("test.jpg", _blank_jpeg_bytes(), "image/jpeg")},
        data={"gallery": "[]"},
    )
    assert res_analyze_bad.status_code == 401


def test_upload_magic_byte_and_zero_face_validation(client):
    # Invalid magic bytes disguised as .jpg
    res_bad_bytes = client.post(
        "/embed",
        headers={"X-Service-Token": "test-secret-token-123"},
        files={"file": ("fake.jpg", b"not-a-real-jpeg-file", "image/jpeg")},
    )
    assert res_bad_bytes.status_code == 400
    assert res_bad_bytes.json()["code"] == "UNSUPPORTED_MEDIA_TYPE"

    # Valid blank JPEG with zero faces rejected on /embed
    res_no_face = client.post(
        "/embed",
        headers={"X-Service-Token": "test-secret-token-123"},
        files={"file": ("blank.jpg", _blank_jpeg_bytes(), "image/jpeg")},
    )
    assert res_no_face.status_code == 422
    assert res_no_face.json()["code"] == "NO_FACE_DETECTED"


def test_embed_and_analyze_synthetic_demo_assets(client):
    demo_dir = Path(__file__).resolve().parent.parent / "demo-data"
    portrait_path = demo_dir / "students" / "STU001.jpg"
    group_path = demo_dir / "classroom_captures" / "classroom_group_demo.jpg"
    if not portrait_path.is_file() or not group_path.is_file():
        pytest.skip("Demo dataset not present")

    res_embed = client.post(
        "/embed",
        headers={"X-Service-Token": "test-secret-token-123"},
        files={"file": ("STU001.jpg", portrait_path.read_bytes(), "image/jpeg")},
    )
    assert res_embed.status_code == 200
    embed_body = res_embed.json()
    assert len(embed_body["embedding"]) == 128
    assert embed_body["modelName"] == "opencv_sface"

    # Reject multi-face group scene on /embed
    res_multi = client.post(
        "/embed",
        headers={"X-Service-Token": "test-secret-token-123"},
        files={"file": ("group.jpg", group_path.read_bytes(), "image/jpeg")},
    )
    assert res_multi.status_code == 422
    assert res_multi.json()["code"] == "MULTIPLE_FACES_DETECTED"

    # Analyze group scene with single gallery vector
    gallery = [{"studentId": "STU001", "embedding": embed_body["embedding"]}]
    res_analyze = client.post(
        "/analyze",
        headers={"X-Service-Token": "test-secret-token-123"},
        files={"file": ("group.jpg", group_path.read_bytes(), "image/jpeg")},
        data={"gallery": json.dumps(gallery), "frameIndex": "0"},
    )
    assert res_analyze.status_code == 200
    analyze_body = res_analyze.json()
    assert analyze_body["thresholdStatus"] == "UNTUNED"
    assert len(analyze_body["faces"]) > 1
    assert all(face["cropBase64"] for face in analyze_body["faces"])
