# Handoff
- Date: 2026-12-20
- Branch: `Reantaso` (permanent working branch from now on; stacked on `feat/opencv-camera` @ `6a44717`)
- Task: A) fix enrollment face recognition; B) iPhone/stream camera source for the OpenCV service.

## Root cause (A)
`useFaceApi.startCamera()` awaited face-api/TensorFlow model loading *before* `getUserMedia`; the load throws “The highest priority backend 'wasm' has not yet been initialized…” (reproduced headless + confirmed in Firefox), so the camera never started and Capture stayed disabled. Enrollment no longer needs browser models at all.

## Files changed
- `gate-frontend/src/composables/useFaceApi.ts` — camera starts immediately; tfjs loads lazily in background (terminal liveness degrades readably, capture unaffected).
- `gate-frontend/src/views/EnrollmentView.vue` — no browser camera anymore: source selector (webcam + cameras table), service WS stream with face box, **self-check list** (service reachable / frame received / face found / width+sharpness+frontal with measured values / embedding valid), Capture Sample embeds the current service frame server-side.
- `gate-backend`: migration `…000013` (`cameras.source_type/rotation/mirror`); `App\Rules\PrivateStreamUrl` (rtsp/http + private LAN only, public rejected); `CameraRequest` source fields; `CamerasController` (serialize source fields — URL never returned; `test-connection` endpoint; recognition-token opens the source server-to-server via `VisionClientService::openSource/testSource`); `CameraService::sourceConfig` (decrypts URL server-side only).
- `gate-vision/server.py` — only the service opens cameras: per-source capture threads (latest frame only, buffersize 1, cap 1280px, reconnect backoff), rotation/mirror transforms, `POST /sources/open` + `POST /sources/test` (≤5s, resolution/fps/preview/reason), private-URL re-validation, quality metrics in WS detections, `/embed` now logged. `matcher.py` unchanged.
- `gate-frontend/src/views/CamerasView.vue` — source type/rotation/mirror fields + Test Connection (pass/fail, resolution, fps, preview). `api.ts`/`types.ts` updated. Docs: both READMEs (iPhone setup: same network, app serves MJPEG/RTSP or pushes to MediaMTX, H.264 720p, auto-lock off), `AGENTS.md` (+only service opens cameras; stream URLs private LAN only).

## Verification
- Pest 36 passed (private-URL accept/reject incl. public IP, URL never serialized, test-connection forwarding + readable failure, source opened server-to-server with stored URL); pytest 16 passed (URL validation, transforms, source test success/failure); Vitest 13, lint + build pass.
- Browser (headless Chromium, synthetic MJPEG stream as the “phone” source): enrollment self-checks all green (frame 640×480, face found, width 230px, sharpness ~154, frontal), Capture Sample saved repeatedly (DB: `samples_count` 1→3, `model=sface`, `face.enrolled` audit rows); Test Connection UI: good URL → Connected 640×480, dead port → readable Failed, public IP → readable Failed.
- `/sources/test` direct: ok 640×480 with preview. `camera_events` still 0 (YOLO off).
- NOT verified (needs hardware/people): real iPhone end-to-end, cross-camera enroll↔recognize similarity, 30-min soak (fps/CPU/latency under real scene), laptop-webcam enrollment with a real face (frames in this env are dark; service capture itself works). Run `POST /cameras/test-connection` + the enrollment self-check on the real devices first.

## Open issues
- iPhone app choice still to verify in the App Store at install time (O1 LAN MJPEG/RTSP preferred; O2 MediaMTX fallback). Home Wi-Fi assumed; campus Wi-Fi may need hotspot.
- Existing legacy face-api profiles still need re-enrollment (unchanged).
- WS binds 127.0.0.1 (dev); production needs a proxy/token decision.

## Commands to run
```bash
php artisan migrate
cd gate-vision && .venv/bin/python main.py   # YOLO_ENABLED=false default
php artisan reverb:start && php artisan queue:work --sleep=1
```
