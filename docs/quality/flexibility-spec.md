# Flexibility specification (ISO/IEC 25010 — Flexibility)

Status: **draft for approval**. Companion: [25010 gap map](25010-map.md),
[maintainability-spec.md](maintainability-spec.md) (REQ-MNT-03).

## Requirements

### REQ-FLEX-01 — Per-camera recognition settings, isolated
Each camera may override `detect_width`, `min_face_width`, and
`recognition_config` (ROI, min sharpness, min brightness). Settings
never leak between cameras; unset means global defaults
(detect 1280, min width 80px, sharpness 30, brightness 40).
- Acceptance (automated): `CameraSourceTest` (settings stored,
  forwarded to vision, validation); `test_shared_recognition.py`
  (two sources, independent trackers/settings);
  `test_matcher.py` recognition-settings defaults/overrides tests.

### REQ-FLEX-02 — Global identity thresholds stay global until calibrated
Cosine threshold (0.45) and margin (0.08) are global config
(`config/gate.php` mirrored to vision env). Per-camera identity
thresholds are **not** introduced until live per-camera evaluation
justifies them (see functional-suitability spec).
- Acceptance (review): no per-camera threshold fields exist; changing
  globals requires the evaluator decision rule in that spec.

### REQ-FLEX-03 — Runtime tuning without redeploy
Process interval, stream fps, embed cap, and release delay are
environment-configurable on the vision service; camera rotation/
mirror/enabled are admin-editable; all take effect on next source
registration without code changes or DB migrations.
- Acceptance (manual): env table in root `README.md`; source
  re-registration behavior in `server.py:SourceManager.register`.

### REQ-FLEX-04 — Effective values are observable
Diagnostics report effective (post-cap) detection width and minimum
face width per source, so a configured 1920px detect width on a
1600px-capped inference frame is visible as 1600, not silently taken
at face value.
- Acceptance (automated): diagnostics keys in vision tests;
  Cameras page diagnostics toggle (admin).

## Known gaps

1. **No settings UI:** per-camera values are API/DB-only today;
   operators cannot see or edit them in the Cameras form. Add fields
   when that form is next touched (effective values only, REQ-FLEX-04).
2. **Silent cap mismatch:** validation allows `detect_width` up to
   4096 while inference frames cap at `DETECT_MAX_WIDTH` (1600).
   Either per-camera-raise the cap or warn at save time — decision
   deferred until a >1600px source camera is actually deployed.
3. **ROI is all-or-nothing rectangle:** polygon/multiple regions are
   out of scope until a real placement needs them.
