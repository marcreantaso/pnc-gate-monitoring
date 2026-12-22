# gate-vision

Stateless OpenCV face service for PnCGA. It does face detection (YuNet),
embedding (SFace), IoU tracking with 3-of-5 voting, and live recognition
labels for the camera view. **YOLO is off by default** (`YOLO_ENABLED=false`):
nothing imports ultralytics, no YOLO model loads, and no `camera_events`
rows are written. The legacy YOLO/ByteTrack line-crossing worker is kept in
`yolo_worker.py` and only runs when `YOLO_ENABLED=true`.

Laravel stays the only data store and the only place gate decisions are
made. This service has no database, binds to `127.0.0.1`, and is
informational: the camera view never opens a gate and never writes an
access decision. Camera credentials come from `.env` and never reach the
browser. Names are only sent to browsers holding a short-lived
Laravel-issued token with identity permission; everyone else receives
boxes only. A wrong name is worse than no name: below-threshold or
ambiguous matches are “Unknown”.

## Run

```bash
cd gate-vision
python3 -m venv .venv && . .venv/bin/activate
pip install -r requirements.txt
export VISION_INTERNAL_SECRET=<same value as gate-backend/.env>
python3 main.py        # HTTP 127.0.0.1:8766 (/health, /embed), WS 127.0.0.1:8765 (/stream)
```

Optional legacy YOLO worker (requires AGPL-3.0 acceptance):
`pip install -r requirements-yolo.txt` and start with `YOLO_ENABLED=true`.

## Models (download locally — never committed)

From the [OpenCV Zoo](https://github.com/opencv/opencv_zoo), placed in
`gate-vision/models/` (gitignored):

| File | Source | SHA-256 |
|---|---|---|
| `face_detection_yunet_2023mar.onnx` | `models/face_detection_yunet/` | `8f2383e4dd3cfbb4553ea8718107fc0423210dc964f9f4280604804ed2552fa4` |
| `face_recognition_sface_2021dec.onnx` | `models/face_recognition_sface/` | `0ba9fbfa01b5270c96627c4ef784da859931e02f04419c829e83484087c34e79` |

## Endpoints

- `GET /health` — `{status, modelsLoaded, galleryCount, cameraOpen, fps}`.
  Missing model files → `status: "degraded"` with `modelsError` set
  (readable failure state, no crash).
- `POST /embed` — raw JPEG body in; `{ok, embedding, quality, reason}` out.
  Quality gates run first; zero faces and multiple faces both reject (the
  intended person must be the only face). Every rejection carries a measured
  reason and a
  machine-readable `quality.reasonCode` (`no_face_detected`, `multiple_faces_detected`, `too_small`,
  `blurry`, `too_dark`, `not_frontal`, `partially_obstructed`,
  `partially_outside_frame`, `low_detector_confidence`, or `acceptable`).
- `WS /stream?token=<laravel-token>` — each message carries the frame
  (base64 JPEG) **together with** its detections
  (`{box, trackId, state: checking|unknown|recognized, identity}`), so
  labels never drift from faces. `identity` is `{displayId, name, program}`
  only for permitted sessions.

The gallery (student number, name, program, embeddings) is fetched from
Laravel's internal endpoint (`GET /api/internal/face-gallery`, shared-secret
header, every call logged in `security_logs`) at startup and refreshed
every 30 s. Capture source: `RTSP_URL` when set (FFMPEG backend), otherwise
the local webcam (`WEBCAM_INDEX`).

## Recognition pipeline

| Step | OpenCV function | Parameters | Purpose |
|---|---|---|---|
| Capture | `cv2.VideoCapture` | `CAP_V4L2` webcam, `CAP_FFMPEG` stream, `BUFFERSIZE 1`, latest frame only, width capped 960 | Never decode stale frames |
| Detection | `cv2.FaceDetectorYN` (YuNet) | score 0.6, NMS 0.3, topK 5000, `setInputSize` per frame size (locked) | Locate faces |
| Quality gate | `cv2.Laplacian`, landmarks, HSV | face width and height >= 80 px, sharpness >= 30, frontal pose, brightness (HSV V mean) >= 40, detection score >= 0.6, face fully in frame, all landmarks inside the box; contrast and pose (yaw/roll proxies) recorded for diagnostics | Reject unusable faces with a measured reason code |
| Alignment + embedding | `FaceRecognizerSF` | `alignCrop` then `feature`, L2 normalized | 128-dim SFace descriptor |
| Matching | cosine similarity | threshold 0.45, margin 0.08 (margin skipped with one enrolled student) | Identify only when certain |
| Tracking | IoU association + `cv2.KalmanFilter` | constant velocity, IoU 0.3, coasts through 2 missed detections | Stable boxes, survive brief misses |
| Temporal voting | 3 of last 5 checks | holds until another identity wins 3 in a row | Never show a one-frame guess |
| Output states | Checking / Unknown / identity | identity only when the token allows it | ID number, name, program |

Stream rate: `STREAM_FPS` (default 15) sets how often frames are sent per client; face processing is capped separately by `FACE_PROCESS_INTERVAL` (default 5 fps).

Thresholds live in `config/gate.php` / `.env` (`FACE_COSINE_THRESHOLD`,
`FACE_MARGIN`) and in `matcher.py` defaults. Diagnostics (cosine, margin,
quality values) are sent only for admin sessions with `diagnostics=1`.

**Known limitation:** OpenCV provides no passive liveness detection. A
printed photo or a phone screen showing an enrolled face can pass the
match. Treat recognition as a convenience label, not proof of presence;
the gate decision logic (Laravel) is the authority.

## Camera sources

Only this service opens cameras — enrollment and the live view both
consume its WebSocket stream, so the browser and the service never fight
for one device. Sources are opened server-to-server by Laravel:

- `POST /sources/open` `{source_id, type: webcam|stream, url?, webcam_index?, rotation, mirror}`
  — starts (or keeps) one capture thread per source; latest frame only
  (`CAP_PROP_BUFFERSIZE 1`), width capped at 1280px, reconnect with
  backoff (1s → 30s). The default `webcam` source comes from
  `WEBCAM_INDEX`/`RTSP_URL` env at startup.
- `POST /sources/test` — same config; opens the source for up to 5s and
  returns `{ok, width, height, fps, previewFrame, reason}` with readable
  reasons (unreachable/authentication failed, invalid data/timeout).
  The preview frame is returned once and never stored.
- Stream URLs must be `rtsp://` or `http://` to a **private LAN**
  (RFC1918/loopback/mDNS) address — enforced in Laravel and re-checked
  here; public addresses are rejected. Credentials in URLs never reach
  the browser (Laravel decrypts server-side and calls `/sources/open`).
- Rotation (0/90/180/270) and mirror are applied per source at capture.
- WS `/stream?source=<id>&token=…` — a dropped phone source reports
  “Camera offline” and reconnects automatically; other sources (incl.
  the laptop webcam) are unaffected.

## Tests, evaluation, licenses

```bash
.venv/bin/python -m pytest tests/ -q
MODELS_DIR=<models> .venv/bin/python ../scripts/evaluate.py --enroll <dir> --test <dir> \
  [--gallery-mode centroid|max] [--meta tags.csv] [--json-out results.json]
# Full production pipeline (decode -> detect -> quality -> embed -> threshold+margin);
# counts every failure and prints detection recall, FAR/FPIR, FNIR, rank-1,
# unknown rate, confusion matrix and a threshold x margin sweep.
# Calibration claims require independent labeled CCTV images from a
# different session than enrollment — smoke/derived images prove nothing.
```

- YuNet model: **MIT** (OpenCV Zoo). SFace model: **Apache-2.0** (OpenCV Zoo).
- Legacy YOLO models (Ultralytics): **AGPL-3.0** — confirm compliance (or
  obtain a commercial license) before any closed-source/commercial use.
  The default install does not include ultralytics at all.
- No InsightFace or dlib anywhere. Face embeddings are 128-dim SFace
  vectors, compared by cosine similarity in Laravel (`FaceMatchService`);
  records enrolled under any other model show “Re-enroll required” and
  are never matched.
