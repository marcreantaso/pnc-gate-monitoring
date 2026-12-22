# Compatibility specification (ISO/IEC 25010 — Compatibility)

Status: **draft for approval**. Companion: [25010 gap map](25010-map.md),
[maintainability-spec.md](maintainability-spec.md) (REQ-MNT-01/04).

## Requirements

### REQ-COMP-01 — One interoperable stack
Browser ↔ Laravel (HTTPS/JSON + Sanctum cookies) ↔ MySQL;
Laravel ↔ vision over loopback HTTP/WS with shared secret;
vision ↔ cameras over RTSP/HTTP (private LAN only, REQ-SEC-09).
No other database, framework, or cloud recognition service may be
introduced without an ADR.
- Acceptance (review): repo tree and `AGENTS.md` single-backend rule;
  no external recognition APIs in dependencies.

### REQ-COMP-02 — API contract compatibility
REST paths/methods/fields and the gallery payload shape are additive-
only unless a spec change is approved (REQ-MNT-04). The WebSocket
frame/detection message shape is treated the same way.
- Acceptance (automated): Pest response-shape assertions; frontend
  `tsc` types (`FaceDetection`, `CameraRecord`) compile against the
  payload; vision tests assert payload keys.

### REQ-COMP-03 — Browser compatibility floor
The operator UI targets current evergreen browsers (ES modules,
WebSocket, `ResizeObserver`, canvas `roundRect` with graceful
degradation acceptable). No IE-era support is attempted.
- Acceptance (manual): Cameras/Enrollment pages in the team's current
  Chrome/Chromium; CI production build succeeds.

### REQ-COMP-04 — Model and media format compatibility
Face models are pinned ONNX files (YuNet 2023mar, SFace 2021dec) with
SHA-256 checksums recorded in `gate-vision/README.md`; enrollment
images must be genuine JPEG/PNG by signature (REQ-SEC-06), deviations
are rejected, not silently converted.
- Acceptance (automated): `EnrollmentImageValidator` tests;
  checksum verification step is manual (documented in README).

## Known gaps

1. **Camera codec matrix unverified:** deployments so far are a single
   stored RTSP stream per camera (measured 1280×720 on MISD CAMERA 2);
   H.264/HEVC and main-vs-substream behavior per camera model are not
   yet recorded in this document — fill in from the live audit when
   each camera is profiled.
2. **Canvas `roundRect` fallback:** older browsers without it would
   throw during label drawing; add a `fillRect` fallback when the
   compatibility floor is next revised.
3. **Fresh-clone model acquisition** depends on manual download
   (by design — models are never committed); checksum verification is
   documented but not automated.
