# HANDOFF — PnCGA gate monitoring (current state)

Updated 2026-12-22. `main` CI green (Pest · pytest · Vitest+build). Run/setup: root `README.md`. Rules: `AGENTS.md`. Specs: `docs/quality/`; plan: `docs/gate-deployment-plan.md`.

## Architecture
- `gate-backend/` Laravel 11 + MySQL (only data store/authority); `gate-frontend/` Vue 3; `gate-vision/` Python/OpenCV (YuNet+SFace, loopback, stateless, YOLO off).
- Vision never opens a gate; recognition is guard-facing information.

## Implemented on main
- Enrollment: signature validation (HEIF disguises rejected), multi-face rejection, duplicate blocking, department end-to-end (CSV, gallery, vision payload, labels), credential lifecycle, face delete/reset gated on backup + audit.
- Recognition: native inference vs 960px preview + diagnostics;
  quality reason codes, 80px gate; cosine 0.45 + margin 0.08; 3-of-5
  voting; Unknown interrupts pending and expires stale identities;
  velocity tracking through crossings; quality-first embed scheduling
  (cap 3/cycle); quality failures cast no vote; recheck every 3 cycles.
- Cameras page: tiles auto-recognize (no start panel; gateway tiles
  use detections-only `frames=0`); canvas 3-line labels (name/program/
  department, ID in diagnostics only); add/edit form auto-closes on
  save; Nunito + JetBrains Mono typography.
- Per-camera detect_width/min_face_width/ROI/sharpness/brightness
  (DB+API, unset = global defaults). Gallery empty-clears vs
  failure-keeps; backups work on MySQL and sqlite.

## Pending (needs people/hardware/data)
- Volunteer matrix at a close gate camera (1.5/3/5 m) → calibrate thresholds via `scripts/evaluate.py`. Defaults frozen until then.
- Dedicated close-range gate camera: MISD CAMERA 2 faces measured
  23-40px at 1280x720 — below the 80px gate; software cannot fix that.
- GitHub branch protection requiring CI on main (manual setting).
- Pint enforcement + coverage measurement (test-count ratchet for now:
  Pest 65, pytest 76, Vitest 22).

## Known limits
- No passive liveness: a photo/screen can be recognized. Face must
  never be the sole gate factor.
- Thresholds uncalibrated for this campus; no accuracy claims without
  the evaluator table on independent labeled images.
