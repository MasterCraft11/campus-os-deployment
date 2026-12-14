# CampusOS Face Attendance Service (Python 3.11)

Local, loopback-only FastAPI service (`127.0.0.1:8001`) using OpenCV **YuNet** (face detection) and **SFace** (128-D face recognition) on CPU.

## Setup (Windows / Python 3.11)

```powershell
cd services/face-attendance
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
```

## Model Integrity

Required files in `services/face-attendance/models/` (git-ignored):
- `face_detection_yunet_2023mar.onnx` (MIT)
- `face_recognition_sface_2021dec.onnx` (Apache-2.0; weights license covers model files, not undisclosed training data)

On startup, `config.verify_model_hashes()` verifies both SHA-256 checksums and refuses to start on mismatch.

## Running Locally

Set `FACE_SERVICE_TOKEN` in the repo `.env` (or environment), then start from `services/face-attendance`:

```powershell
.\.venv\Scripts\python.exe app.py
```

Endpoints:
- `GET /health` — unauthenticated status & model hash verification check.
- `POST /embed` — requires `X-Service-Token`; validates one uploaded image, enforces exactly 1 face, returns bbox + 128-D embedding.
- `POST /analyze` — requires `X-Service-Token`; accepts image + JSON `gallery` of `{studentId, embedding[]}`, returns detections, similarity scores, `UNTUNED` buckets, duplicate flags, and JPEG base64 crops. Raw images are never written to disk.

## Running Tests & Threshold Evaluation

```powershell
.\.venv\Scripts\pytest.exe
.\.venv\Scripts\python.exe evaluate.py --data-dir path\to\labelled-volunteer-data
```
