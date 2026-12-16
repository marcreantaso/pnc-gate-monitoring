# Handoff
- Date: 2026-12-16
- Branch: `feat/cctv-monitoring`
- Task: Phase 7 — cameras CRUD/status, 1/4/9 grid (mobile single-stream), event timeline, vision worker (YOLO+ByteTrack+line crossing), informational-only counts, snapshot retention, footage-view logging.
- Root cause: n/a (feature phase). No camera models, gateway tokens, or vision worker existed.
## Files changed
- Backend: migration `000008` (cameras with encrypted RTSP, camera_events); `Camera`/`CameraEvent` models; `CamerasController` (CRUD, status from camera heartbeats, view-token issuing 5-min HMAC tokens against CAMERA_GATEWAY_URL, events timeline, snapshot streaming); `VisionIngestController` (shared-secret internal API, snapshot storage, broadcast `CameraEventOccurred` on private cameras channel); prune-retention now also deletes expired camera events/snapshots; every view-token/snapshot view writes footage.viewed security log. No access-decision/population code touched.
- `gate-vision/`: Python worker (OpenCV RTSP capture, Ultralytics YOLO person detection + ByteTrack persist tracking with centroid fallback, per-camera line crossing → signed POST with JPEG snapshot, in-memory retry queue), requirements, .env.example, README (run + licenses: YOLO AGPL-3.0, no InsightFace).
- Frontend: Cameras page (CRUD form incl. line config, 1/4/9 grid with lazy HLS tiles via hls.js, mobile single-live-stream, event timeline with snapshot viewing), Cameras nav; README Licenses section.
## Verification results
- PHP lint + `python3 -m py_compile gate-vision/main.py` OK; migration applied on dev MySQL OK; fresh-DB migrate still unverified (local privileges).
- HTTP smoke: camera create 201 (RTSP stored encrypted, never returned), heartbeat → status online, view-token simulated (no gateway configured) + footage.viewed logged; ingest without secret 401, with secret 201; timeline shows event; snapshot serves JPEG and logs footage.viewed (2 rows); retention prune OK (0 expired).
- `audit:verify` chain OK (98 rows). Frontend build+lint pass.
## Open issues
- No real camera/gateway/vision run tested: YOLO/ByteTrack runtime, MediaMTX/go2rtc token validation at the gateway, and Reverb live delivery are unverified (worker compiles; ingest/broadcast paths verified via API smoke with log-driver broadcast).
- Vision worker itself has no DB access (by design); if VISION_INTERNAL_SECRET is unset the ingest endpoint returns 503.
- Prior branches unmerged into `main`; dev DB contains smoke camera/event.
## Next step
Proceed with Phase 8 (hardening) on `feat/hardening` after merging prior branches.
## Commands to run
```bash
php artisan migrate
php artisan security:prune-retention
cd gate-vision && pip install -r requirements.txt && python3 main.py
npm --prefix gate-frontend run build
```
