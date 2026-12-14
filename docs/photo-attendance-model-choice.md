# CampusOS — Face Detection & Recognition Model Selection

> **Status**: Phase 1 approved (`OpenCV YuNet + SFace`, CPU-only). Verified official model files downloaded to git-ignored `services/face-attendance/models/`.
> **Hardware Target**: CPU-only execution via standard `opencv-python` (`cv2.FaceDetectorYN` + `cv2.FaceRecognizerSF`). No GPU packages installed.

---

## 1. Side-by-Side Comparison

| Criterion | **Option 1: OpenCV YuNet + SFace** | **Option 2: `face_recognition` (dlib)** | **Option 3: InsightFace (`buffalo_sc` / `buffalo_l`)** |
| :--- | :--- | :--- | :--- |
| **Detector + Recognizer** | `FaceDetectorYN` (YuNet, 5-point landmarks) + `FaceRecognizerSF` (SFace, 128-D embedding) | dlib HOG or MMOD CNN detector + 68-landmark shape predictor + dlib ResNet-34 (128-D embedding) | SCRFD (`det_500m` / `det_10g`) + ArcFace (`MobileFaceNet` / `ResNet50@WebFace600K`, 512-D embedding) |
| **Model Footprint (Disk)** | **~39 MB total** (FP32: YuNet ~230 KB + SFace ~38.7 MB; INT8 variants ~10 MB total) | **~118 MB total** (`shape_predictor_68_face_landmarks.dat` ~95–100 MB + `dlib_face_recognition_resnet_model_v1.dat` ~22 MB) | **`buffalo_sc`: ~16 MB** (edge/CPU)<br>**`buffalo_l`: ~326 MB** (server/high-res) |
| **Local CPU Speed (Approximate)** | **Very Fast:** YuNet ~1.5–15 ms/frame (varies with resolution); SFace ~10–25 ms/aligned face | **Moderate (HOG) / Slow (CNN):** 68-landmark ~1–10 ms/face + ResNet ~20–80 ms/face; HOG struggles on small/angled group faces | **`buffalo_sc`:** ~20–50 ms detect + ~5–12 ms/face<br>**`buffalo_l`:** ~150–300 ms detect + ~20–40 ms/face |
| **RTX 4050 GPU Option** | Not required (CPU already fast); standard `opencv-python` wheel is CPU-only unless OpenCV is custom-built with CUDA | Standard `pip` wheel is CPU-only unless dlib is compiled from source with CUDA toolkit | Optional GPU via `onnxruntime-gpu` (`CUDAExecutionProvider`) without recompiling weights |
| **Code Licence** | **Apache License 2.0** (`opencv/opencv`) and **MIT / Apache-2.0** (`opencv/opencv_zoo`) | **MIT License** (`ageitgey/face_recognition`) + **Boost Software License 1.0 (BSL-1.0)** (`davisking/dlib`) | **MIT License** (`deepinsight/insightface`) |
| **Pretrained Weights Licence** | **YuNet:** **MIT License**<br>**SFace:** **Apache License 2.0** | **CC0 1.0 Universal (Public Domain Dedication)** (`ageitgey/face_recognition_models` / `davisking/dlib-models`) | **Non-commercial research purposes only** (Model Zoo packs `buffalo_l`, `buffalo_sc`, etc.; commercial/production use requires a separate license from InsightFace) |
| **Windows + Python 3.11 Install** | **Easy:** Prebuilt `cp311-win_amd64` binary wheels via `pip install opencv-python` (no C++ compiler needed) | **Hard:** `dlib` typically has no Windows Python 3.11 PyPI wheel; requires Visual Studio C++ Build Tools + CMake compilation from source (or community `.whl` mirrors), and `face_recognition_models` depends on legacy `pkg_resources` | **Medium–Hard:** `pip install insightface` compiles Cython C++ extensions (`Microsoft Visual C++ 14.0 or greater is required`) unless Visual Studio C++ Build Tools are installed or a third-party Windows `.whl` is used |
| **Usable in College Deployment?** | **Yes (Unrestricted):** Permissive Apache-2.0 / MIT code and weights allow academic, internal college IT deployment, or future commercial use cleanly | **Legally Yes, Operationally Fragile:** Permissive licenses, but painful Windows C++ builds and weaker HOG group-photo detection | **Research Prototype Only:** Acceptable strictly for non-commercial academic research, **blocked** for institutional/commercial production deployment without a paid InsightFace license |

---

## 2. Verified Licence Details & Official Links

### Option 1 — OpenCV YuNet + SFace (`opencv` + `opencv_zoo`)
- **Code Licence (`opencv/opencv` / `opencv-python`)**: **Apache License 2.0**
  - Repo & Licence: <https://github.com/opencv/opencv/blob/4.x/LICENSE>
- **Detector Code & Weights (`face_detection_yunet`)**: **MIT License**
  - Model Card / Repo: <https://github.com/opencv/opencv_zoo/tree/main/models/face_detection_yunet>
- **Recognizer Code & Weights (`face_recognition_sface`)**: **Apache License 2.0**
  - Model Card / Repo: <https://github.com/opencv/opencv_zoo/tree/main/models/face_recognition_sface>
- **Notes**: `cv2.FaceDetectorYN` and `cv2.FaceRecognizerSF` have been built directly into `opencv-python` since OpenCV 4.5.4+. Weights are single `.onnx` files stored explicitly under `services/face-attendance/models/` (no hidden `~/.cache` downloads).

### Option 2 — `face_recognition` (dlib-based)
- **Wrapper Code Licence (`ageitgey/face_recognition`)**: **MIT License**
  - Repo & Licence: <https://github.com/ageitgey/face_recognition/blob/master/LICENSE>
- **Core C++ Library Licence (`davisking/dlib`)**: **Boost Software License 1.0 (BSL-1.0)**
  - Repo & Licence: <https://github.com/davisking/dlib/blob/master/LICENSE.txt>
- **Pretrained Weights Licence (`ageitgey/face_recognition_models` / `davisking/dlib-models`)**: **CC0 1.0 Universal (Public Domain Dedication)**
  - Model Repo & Licence: <https://github.com/ageitgey/face_recognition_models/blob/master/LICENSE>
  - Upstream Models Repo: <https://github.com/davisking/dlib-models/blob/master/LICENSE>
- **Notes**: Despite clean licensing, `pip install dlib` on Windows + Python 3.11 forces source compilation requiring MSVC Build Tools + CMake, making fresh setup on college lab/server machines error-prone.

### Option 3 — InsightFace (`deepinsight/insightface`)
- **Code Licence (`deepinsight/insightface`)**: **MIT License**
  - Repo & Licence: <https://github.com/deepinsight/insightface/blob/master/LICENSE>
- **Pretrained Weights Licence (`buffalo_l`, `buffalo_sc`, `buffalo_s`, `antelopev2`)**: **Non-commercial research purposes only**
  - Repo Model Zoo & Licence Notice: <https://github.com/deepinsight/insightface#license>
- **Notes**: InsightFace separates its MIT codebase from its pretrained weights. If a college deploys CampusOS operationally (or treats institutional deployment outside pure research), a commercial model license from InsightFace AI Technology Limited is required. In addition, installing the `insightface` Python package on Windows Python 3.11 triggers Cython C++ compilation unless MSVC Build Tools or an unofficial wheel is used.

---

## 3. Recommendation

**Recommend: Option 1 — OpenCV YuNet (`face_detection_yunet_2023mar.onnx`) + SFace (`face_recognition_sface_2021dec.onnx`).**

### Why this fits CampusOS best
1. **Zero licensing ambiguity for college deployment**: Both the OpenCV runtime and both pretrained `.onnx` models are permissively licensed (**MIT** + **Apache-2.0**), unlike InsightFace's non-commercial-research-only pretrained weights.
2. **Reliable Windows + Python 3.11 installation**: `opencv-python` provides official `cp311-win_amd64` wheels with zero Visual Studio Build Tools or CMake prerequisites, unlike `dlib` and `insightface`.
3. **Fast CPU execution + explicit local storage**: At ~39 MB total (or ~10 MB INT8), YuNet + SFace run in tens of milliseconds per classroom photo on a standard CPU—no CUDA setup required—and load cleanly from explicit files in `services/face-attendance/models/`.
4. **Honest calibration reminder**: As with any face recognition model, cosine similarity thresholds must be treated as **`UNTUNED`** placeholders in V1 until calibrated on consenting volunteer classroom photos.

*(Alternative if you strictly want higher recall on dense/distant faces for an academic-only non-commercial demo and already have MSVC Build Tools installed: InsightFace `buffalo_sc` or `buffalo_l`, with the non-commercial research licence clearly noted.)*

---

## 4. Approved Model Artifacts & Integrity Manifest

Both model files were downloaded directly from the official `opencv/opencv_zoo` repository and stored in git-ignored `services/face-attendance/models/`. The Python service verifies both SHA-256 checksums on startup and refuses to boot on mismatch.

| Model | Exact File Name | Official Source URL (`opencv/opencv_zoo`) | Size (Bytes) | Licence | Verified SHA-256 |
| :--- | :--- | :--- | ---: | :--- | :--- |
| **YuNet** (Detector) | `face_detection_yunet_2023mar.onnx` | <https://github.com/opencv/opencv_zoo/raw/main/models/face_detection_yunet/face_detection_yunet_2023mar.onnx> | `232589` | **MIT License** | `8f2383e4dd3cfbb4553ea8718107fc0423210dc964f9f4280604804ed2552fa4` |
| **SFace** (Recognizer) | `face_recognition_sface_2021dec.onnx` | <https://github.com/opencv/opencv_zoo/raw/main/models/face_recognition_sface/face_recognition_sface_2021dec.onnx> | `38696353` | **Apache License 2.0** | `0ba9fbfa01b5270c96627c4ef784da859931e02f04419c829e83484087c34e79` |

> [!NOTE]
> **Training Data Caveat**: OpenCV Zoo does not state the training dataset(s) used to train `face_recognition_sface_2021dec.onnx`. The **Apache License 2.0** applies to the model file/weights and OpenCV wrapper code, **not** the underlying training data.

> [!IMPORTANT]
> **UNTUNED Thresholds**: All detection and cosine-similarity matching thresholds in `services/face-attendance/config.py` are conservative **`UNTUNED`** placeholders and must not be cited for accuracy until calibrated with `services/face-attendance/evaluate.py` on consenting volunteer photos.
