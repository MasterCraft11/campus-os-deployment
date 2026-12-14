"""FastAPI microservice for CPU-only OpenCV YuNet + SFace face embedding & analysis."""

from __future__ import annotations

import hmac
import json
import math
from contextlib import asynccontextmanager
from typing import Annotated

import uvicorn
from fastapi import Depends, FastAPI, File, Form, Header, HTTPException, Request, UploadFile
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field, ValidationError, field_validator

from config import (
    EMBEDDING_DIMENSIONS,
    HOST,
    MODEL_SPECS,
    PORT,
    THRESHOLD_STATUS,
    get_service_token,
    get_threshold_summary,
    load_root_env_if_needed,
    verify_model_hashes,
)
from engine import FaceEmbeddingError, OpenCVFaceEngine
from matching import GalleryEntry
from validation import UploadValidationError, decode_validated_image


class GalleryItemPayload(BaseModel):
    studentId: str = Field(min_length=1, max_length=128)
    embedding: list[float] = Field(min_length=EMBEDDING_DIMENSIONS, max_length=EMBEDDING_DIMENSIONS)

    @field_validator("embedding")
    @classmethod
    def check_finite(cls, values: list[float]) -> list[float]:
        for val in values:
            if not math.isfinite(val):
                raise ValueError("Embedding vector contains non-finite float.")
        return values


def verify_service_token(
    x_service_token: Annotated[str | None, Header(alias="X-Service-Token")] = None,
) -> None:
    expected = get_service_token()
    if not expected:
        raise HTTPException(
            status_code=503,
            detail={"error": "Face service token is not configured.", "code": "SERVICE_MISCONFIGURED"},
        )
    if not x_service_token or not hmac.compare_digest(
        x_service_token.encode("utf-8"), expected.encode("utf-8")
    ):
        raise HTTPException(
            status_code=401,
            detail={"error": "Invalid or missing X-Service-Token.", "code": "UNAUTHORIZED"},
        )


@asynccontextmanager
async def lifespan(application: FastAPI):
    load_root_env_if_needed()
    if not get_service_token():
        raise RuntimeError("FACE_SERVICE_TOKEN must be set before starting the face attendance service.")
    # Verify exact SHA-256 checksums of ONNX models; raises ModelIntegrityError on mismatch.
    verify_model_hashes()
    application.state.engine = OpenCVFaceEngine()
    yield


def create_app(engine_override: OpenCVFaceEngine | None = None) -> FastAPI:
    application = FastAPI(
        title="CampusOS Face Attendance Service",
        version="1.0.0",
        lifespan=None if engine_override is not None else lifespan,
    )
    if engine_override is not None:
        application.state.engine = engine_override

    @application.exception_handler(UploadValidationError)
    async def handle_upload_error(_request: Request, exc: UploadValidationError):
        return JSONResponse(
            status_code=exc.status_code,
            content={"error": exc.message, "code": exc.code},
        )

    @application.exception_handler(FaceEmbeddingError)
    async def handle_face_error(_request: Request, exc: FaceEmbeddingError):
        return JSONResponse(
            status_code=exc.status_code,
            content={"error": exc.message, "code": exc.code},
        )

    @application.get("/health")
    def health(request: Request):
        engine: OpenCVFaceEngine | None = getattr(request.app.state, "engine", None)
        return {
            "status": "ok" if engine is not None else "initializing",
            "device": "cpu",
            "detector": MODEL_SPECS[0].model_name,
            "recognizer": MODEL_SPECS[1].model_name,
            "modelHashesVerified": bool(engine and engine.verified_hashes),
            "thresholdStatus": THRESHOLD_STATUS,
        }

    @application.post("/embed", dependencies=[Depends(verify_service_token)])
    async def embed_face(request: Request, file: UploadFile = File(...)):
        engine: OpenCVFaceEngine = request.app.state.engine
        raw_bytes = await file.read()
        try:
            image_bgr, width, height, _mime = decode_validated_image(raw_bytes)
            result = engine.embed_single_face(image_bgr)
        finally:
            await file.close()
            del raw_bytes

        return {
            "bbox": {
                "x": round(result.bbox.x, 2),
                "y": round(result.bbox.y, 2),
                "width": round(result.bbox.width, 2),
                "height": round(result.bbox.height, 2),
            },
            "confidence": round(result.confidence, 4),
            "embedding": result.embedding,
            "modelName": result.model_name,
            "modelVersion": result.model_version,
            "imageWidth": width,
            "imageHeight": height,
        }

    @application.post("/analyze", dependencies=[Depends(verify_service_token)])
    async def analyze_photo(
        request: Request,
        file: UploadFile = File(...),
        gallery: str = Form("[]"),
        frameIndex: int = Form(0),
    ):
        engine: OpenCVFaceEngine = request.app.state.engine
        try:
            parsed_raw = json.loads(gallery)
            if not isinstance(parsed_raw, list):
                raise ValueError("gallery must be a JSON array")
            gallery_items = [GalleryItemPayload.model_validate(item) for item in parsed_raw]
        except (json.JSONDecodeError, ValidationError, ValueError):
            raise HTTPException(
                status_code=400,
                detail={"error": "Invalid gallery payload.", "code": "INVALID_GALLERY"},
            )

        gallery_entries = [
            GalleryEntry(student_id=item.studentId, embedding=tuple(item.embedding))
            for item in gallery_items
        ]

        raw_bytes = await file.read()
        try:
            image_bgr, width, height, _mime = decode_validated_image(raw_bytes)
            faces = engine.analyze_frame(
                image_bgr=image_bgr,
                gallery=gallery_entries,
                frame_index=frameIndex,
            )
        finally:
            await file.close()
            del raw_bytes

        return {
            "width": width,
            "height": height,
            "thresholdStatus": THRESHOLD_STATUS,
            "thresholds": get_threshold_summary(),
            "faces": [
                {
                    "bbox": {
                        "x": round(item.match.bbox.x, 2),
                        "y": round(item.match.bbox.y, 2),
                        "width": round(item.match.bbox.width, 2),
                        "height": round(item.match.bbox.height, 2),
                    },
                    "detectionConfidence": round(item.detection_confidence, 4),
                    "studentId": item.match.student_id,
                    "similarity": round(item.match.similarity, 4),
                    "status": item.match.status,
                    "flaggedForReview": item.match.flagged_for_review,
                    "reviewReason": item.match.review_reason,
                    "frameIndex": item.match.frame_index,
                    "cropBase64": item.crop_base64,
                    "cropMime": item.crop_mime,
                }
                for item in faces
            ],
        }

    return application


app = create_app()

if __name__ == "__main__":
    if HOST not in ("127.0.0.1", "localhost"):
        raise SystemExit(
            f"Refusing to bind non-loopback host '{HOST}'. Service must bind to 127.0.0.1."
        )
    uvicorn.run("app:app", host="127.0.0.1", port=PORT, reload=False)
