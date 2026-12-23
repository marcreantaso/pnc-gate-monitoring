# PnCGA Campus Gate Access and Monitoring

Web-based campus gate entry/exit and monitoring: RFID/QR/barcode credential verification, face enrollment, live camera face recognition (informational labels), and presence/access reporting for administrators and gate operators.

**Recognition never opens a gate and has no liveness detection** — a photo of an enrolled person can be recognized. Laravel + RFID/QR remain the sole authority for access decisions; the camera view is supplementary information.

## Architecture

```
Browser (Vue 3, :5173 dev / served by Laravel in prod)
   │  HTTPS API + Sanctum cookies
   ▼
Laravel 11 API (:8000) ── MySQL 8 (only database, only data store)
   │  loopback only, shared secret (gallery, /embed, source control)
   ▼
gate-vision (:8766 HTTP, :8765 WebSocket) ── RTSP/Wi-Fi cameras
   YuNet detection → quality gates → SFace embedding → IoU/Kalman tracking
   → 3-of-5 vote (cosine ≥ threshold AND margin) → labels
```

| Service | Stack | Port | Role |
|---|---|---|---|
| `gate-backend/` | PHP 8.3, Laravel 11, Sanctum, Reverb | 8000 | API, auth, decisions, audit, gallery source of truth |
| `gate-frontend/` | Vue 3 + TypeScript + Vite + Pinia | 5173 (dev) | Operator/admin UI |
| `gate-vision/` | Python 3.12 + OpenCV (YuNet + SFace) | 8766 / 8765 | Stateless face pipeline, 127.0.0.1 only. YOLO off by default |

## Prerequisites

PHP 8.3 (+ extensions: mbstring, pdo_sqlite, sqlite3, gd, fileinfo, openssl) · Composer 2 · Node 22 · Python 3.12 · MySQL 8 · Git

## Setup (in this order)

### 1. Database
Create an empty database and user in MySQL, e.g. `gate_access`.

### 2. Backend
```bash
cd gate-backend
composer install
cp .env.example .env        # then edit DB_*, VISION_INTERNAL_SECRET, VISION_IDENTITY_SECRET, SEED_ADMIN_*
php artisan key:generate
php artisan migrate --seed  # creates admin from SEED_ADMIN_* values
php artisan serve           # http://localhost:8000
```

### 3. Frontend
```bash
cd gate-frontend
npm install
npm run dev                 # https://localhost:5173 (HTTPS dev server; see gate-frontend/README.md for phone access)
```
Production single-process: `npm run build` (outputs into `gate-backend/public/app`), then just `php artisan serve` serves everything at `:8000`.

### 4. Vision service
```bash
cd gate-vision
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt

mkdir -p models
wget -O models/face_detection_yunet_2023mar.onnx https://github.com/opencv/opencv_zoo/raw/main/models/face_detection_yunet/face_detection_yunet_2023mar.onnx
wget -O models/face_recognition_sface_2021dec.onnx https://github.com/opencv/opencv_zoo/raw/main/models/face_recognition_sface/face_recognition_sface_2021dec.onnx
# SHA-256 checksums: see gate-vision/README.md. Models are never committed.

export VISION_INTERNAL_SECRET=$(sed -n 's/^VISION_INTERNAL_SECRET=//p' ../gate-backend/.env | tr -d '"\r')
export VISION_IDENTITY_SECRET="$VISION_INTERNAL_SECRET"
python3 main.py             # HTTP 127.0.0.1:8766, WS 127.0.0.1:8765
```

**Daily restart (after first-time setup):** backend `php artisan serve`, then in vision: `source .venv/bin/activate` → the two `export` lines above → `python3 main.py`. Verify: `curl http://127.0.0.1:8766/health` → `"status":"ok","modelsLoaded":true`.

## Key environment variables

**Backend** (`gate-backend/.env` — full list in `.env.example`): `DB_*` (MySQL), `APP_URL`, `SANCTUM_STATEFUL_DOMAINS=localhost:5173`, `CORS_ALLOWED_ORIGINS`, `VISION_INTERNAL_SECRET` + `VISION_IDENTITY_SECRET` (must match vision exactly), `FACE_COSINE_THRESHOLD` (0.45), `FACE_MARGIN` (0.08), `SEED_ADMIN_*`.

**Frontend**: `VITE_API_BASE_URL` (backend origin, e.g. `http://localhost:8000`).

**Vision**: `VISION_INTERNAL_SECRET`, `VISION_IDENTITY_SECRET`, `MODELS_DIR` (default `gate-vision/models`), `FACE_COSINE_THRESHOLD`/`FACE_MARGIN` (mirror backend), `DETECT_WIDTH` (1280), `DETECT_MAX_WIDTH` (1600), `FACE_MAX_EMBEDS_PER_CYCLE` (3), `FACE_PROCESS_INTERVAL` (0.2s), `STREAM_FPS` (15), `VISION_HTTP_PORT`/`VISION_WS_PORT`, `YOLO_ENABLED` (**false** — keep off).

## Verify

```bash
curl http://127.0.0.1:8766/health                          # vision ok + galleryCount
cd gate-backend && php artisan test                       # Pest (sqlite, no MySQL needed)
cd gate-vision && python -m pytest tests -q               # vision unit tests
cd gate-frontend && npm test && npm run lint && npm run build
```
CI (`.github/workflows/ci.yml`) runs all of the above on every PR and push to `main`.

## Troubleshooting

| Symptom | Cause / fix |
|---|---|
| Vision `"status":"degraded"`, models missing | Run the model download step or set `MODELS_DIR` |
| `galleryCount: 0` though people are enrolled | Secret mismatch or Laravel down — re-export secrets, start backend first |
| `No module named 'cv2'` | venv not activated, or `pip install` ran in system Python — `source .venv/bin/activate`, then reinstall |
| `address already in use` (8765/8766) | Old vision process alive — `ss -ltnp \| grep 8766`, `kill <pid>` |
| Camera retries forever | PC can't reach camera network; check LAN route/credentials in Cameras admin |
| Faces always `Too far` on a wide camera | Face < 80px at that distance — move camera closer / dedicated gate camera; do not lower thresholds on a guess |

## Recognition guarantees & limits

- A name appears only after quality gates + cosine ≥ threshold + margin + 3-of-5 vote. Otherwise: `Too far`, `Checking`, or `Unknown` — never a guess.
- Only `cameras.view_identities` roles receive names; everyone else gets boxes/states.
- No passive liveness: photos/screens can pass matching (see above).
- Thresholds are defaults pending calibration on a labeled campus dataset via `scripts/evaluate.py`; a wide office camera measured faces at 23–40px (needs ≥80px), so reliable recognition needs a close gate camera.
