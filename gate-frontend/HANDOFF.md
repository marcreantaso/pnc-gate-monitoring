# Handoff
- Date: 2026-12-20
- Branch: `feat/opencv-camera` (stacked on `fix/realtime-connection`)
- Task: Disable YOLO; OpenCV-only (YuNet+SFace) face recognition on the camera view (ID number, name, program per enrolled person). Informational only — camera never opens gates or writes decisions.

## Root cause / change summary
YOLO lived only in `gate-vision/` (ultralytics + ByteTrack line-crossing → `camera_events`). Face pipeline was browser face-api (128-d, Euclidean, no model tracking). Now:

## Files changed
- `gate-vision/`: `main.py` dispatches on `YOLO_ENABLED` (default **false** — ultralytics never imported, nothing YOLO loads, no `camera_events` written; legacy code kept in `yolo_worker.py`); new `server.py` (127.0.0.1 HTTP `/health`+`/embed`, WS `/stream` frame+detections together), `matcher.py` (cosine+margin, quality gates ≥80px/sharpness/frontal, IoU tracker, 3-of-5 vote with 3-consecutive switch hysteresis), `gallery.py` (loads gallery from Laravel internal endpoint, refresh 30s); `requirements.txt` drops ultralytics (→ optional `requirements-yolo.txt`); models downloaded to gitignored `models/` (YuNet MIT `8f2383e4…`, SFace Apache-2.0 `0ba9fbf…`; hashes in README).
- Backend: `config/gate.php` (`vision.yolo_enabled`, service/ws URLs, identity secret; face cosine 0.45/margin 0.08 in settings via `SettingsService` keys `face_cosine_threshold`/`face_margin`); migration `…000012` adds `face_profiles.model/model_version`; `FaceMatchService` = cosine, same-model-only (legacy ⇒ `REENROLL_REQUIRED`, never matches); `VisionClientService` (server-to-server `/embed`); `InternalFaceController` gallery endpoint (shared secret, logged); enrollment forwards frames + duplicate-face block naming the student; terminal verify accepts `frame_base64`; `CameraPolicy::viewIdentities` (Admin today — no other login role exists) + `recognition-token` endpoint logging `footage.viewed`/`camera.identity_viewed`, names stripped server-side without permission; `program` now required on user creation (CSV already had it).
- Frontend: `CamerasView` recognition panel + `FaceLabelOverlay.vue` (ID/name/program beside box; “Unknown”/“Checking” otherwise); YOLO-only UI (line config, event timeline) hidden when flag off via `/cameras/features`; enrollment/terminal send JPEG frames instead of browser embeddings (face-api kept only for liveness hints); enrollment shows “Re-enroll required” for legacy profiles. Avatar-facing settings renamed to cosine/margin.
- Docs: both READMEs (setup, model SHA-256, licenses), `AGENTS.md` (+never show unverified name, YOLO stays off, never commit models/.env), `.gitignore` (`*.onnx`, `models/`).

## Verification
- Pest 30 passed (cosine, model mismatch, duplicate block naming student, gallery token-only + logged, embed forwarding quality/duplicate paths, view-identities permission); pytest 10 passed (vote/margin/IoU/quality); Vitest 13, lint + build pass.
- Live service: `/health` ok (models loaded, gallery 0), `/embed` on sample photo ok (128-d; ~85ms at 640px, ~1.8s at 2048px pre-downscale guard); gallery endpoint 200 with secret / 401 without, fetch logged; WS valid token streams frames+detections, invalid rejected (4401); simulated loop: enrolled face → `recognized` with ID/name/program after 3-of-5, others Unknown, identities stripped without permission; `scripts/evaluate.py` runs (mechanics only — identical-image smoke data, **no accuracy claim**).
- Browser: Cameras panel renders, session streams, timeline/line-config hidden (YOLO off), no page errors. `camera_events` count stayed 0.
- Baselines: vision process ~3% CPU idle (capture retries); embed ~85ms/640px frame. FPS with a real lit scene **not measurable here**: webcam frames in this env are black (camera covered/dark; Firefox also held /dev/video0 earlier; user not in `video` group). Manual matrix (3 enrolled + 1 unenrolled, 1/2/3m, dim light, glasses, 2 faces, phone photo, walk-past) **not run** — needs people + `sudo usermod -aG video $USER` + re-login.

## Open issues
- Manual accuracy matrix + threshold calibration (`scripts/evaluate.py` with real consenting-person folders) still required before trusting labels beyond dev.
- RTSP/Tapo camera hypotheses untested (no camera configured); webcam is the dev source.
- Existing face profiles (dev: ADMIN001 only; 0 students) are legacy face-api ⇒ “Re-enroll required”. All production enrollments must be redone with camera capture.
- WS binds 127.0.0.1 (same-machine dev); production browser access needs a proxy/token decision.
- Separate repo `/home/marc/Documents/YoLo-Algorithm-/` untouched (out of scope).

## Commands to run
```bash
cd gate-vision && cp .env.example .env && .venv/bin/python main.py   # YOLO_ENABLED=false default
php artisan migrate && php artisan reverb:start && php artisan queue:work --sleep=1
```
