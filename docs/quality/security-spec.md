# Security specification (ISO/IEC 25010 — Security)

Status: **draft for approval**. Requirements are written so each one is
verifiable by an existing automated test, a CI check, or a named manual
check. Anything not yet verifiable is listed under "Known gaps", never
silently assumed. Scope: the whole PnCGA system (Laravel + MySQL,
Vue frontend, Python/OpenCV vision service). Companion:
[25010 gap map](25010-map.md).

## Principles

1. Laravel/MySQL is the only data store and the only access authority.
2. The vision service is stateless, loopback-only (127.0.0.1), and has
   no power to open a gate or write an access decision.
3. A wrong identity is worse than none: names appear only after
   threshold + margin + 3-of-5 vote verification.
4. Biometrics of non-enrolled people are never stored, logged, or sent.

## Requirements

### REQ-SEC-01 — Role-based identity visibility
Only users granted `cameras.view_identities` (admin by policy today)
receive names/programs/departments; all other sessions receive boxes
and states only.
- Acceptance (automated): `CameraPolicy::viewIdentities`
  (`gate-backend/app/Policies/CameraPolicy.php:21`); identity stripping
  in `gate-vision/server.py:client_view` + `tests/test_shared_recognition.py`
  (`test_client_view_strips_names_and_diagnostics`); token issuance audit
  in `CamerasController::recognitionToken` (asserted in
  `FaceEmbeddingTest` — identity-view audit row count).
- Manual check: open Cameras page as a non-privileged role; no names in
  the WebSocket payload (browser devtools) or on screen.

### REQ-SEC-02 — Service-to-service authentication
The vision service authenticates gallery fetches with the shared
secret header (503 when unconfigured, 401 when wrong); browser streams
require a short-lived HMAC token issued by Laravel. Tokens never
contain secrets or stream URLs.
- Acceptance (automated): `InternalFaceController::gallery` secret
  checks; `FaceEmbeddingTest` (unauthorized without secret);
  `server.verify_token` HMAC compare in `gate-vision/server.py`.

### REQ-SEC-03 — Secrets and stream credentials
RTSP URLs are encrypted at rest (model cast) and decrypted only
server-to-server (Laravel → vision); browsers never receive them.
`.env`, model files, and credentials are never committed. Service logs
never print names, embeddings, URLs, or secrets.
- Acceptance (automated): `CameraSourceTest` asserts responses never
  contain the URL/password; log statements in `gate-vision/server.py`
  print counts/quality metrics only (code review item in PRs).
- Manual check: `git grep` for credential patterns before merge
  (part of the pre-commit staged-file check in `AGENTS.md`).

### REQ-SEC-04 — Gallery integrity
Only consented (`consented_at` set), sface-model profiles with
samples > 0 enter the gallery. Fetch outcomes are distinguished:
successful empty gallery clears recognition; failed/invalid fetch
keeps the previous gallery. Embeddings are validated (128-dim, finite,
non-zero) and swapped atomically.
- Acceptance (automated): `gate-vision/tests/test_gallery.py`
  (empty vs failure vs invalid rows, refresh clear/keep);
  gallery query filters in `InternalFaceController`.

### REQ-SEC-05 — Audit trail
Security-relevant events are recorded in `security_logs`: gallery
fetches, identity views, face enrollments, duplicate rejections,
profile deletions/resets, imports/exports, user/credential changes.
The audit hash chain is verifiable (`audit:verify` commands exist).
- Acceptance (automated): Pest tests asserting `security_logs` rows for
  the events above (e.g. `FaceDuplicateTest`, `FaceProfileActionsTest`).

### REQ-SEC-06 — Enrollment integrity
Enrollment requires recorded consent; uploaded frames are validated by
file signature (HEIF-disguised-as-JPEG and mismatches rejected),
multi-face frames are rejected by the vision service, quality gates
apply, and enrolling a face that already matches another student is
blocked and audited.
- Acceptance (automated): `EnrollmentImageValidator` unit tests;
  HEIF enrollment rejection test (`FaceEmbeddingTest`); multi-face
  rejection (`test_matcher.py`); duplicate blocking
  (`FaceDuplicateTest`); signature checks in `employees:sync`
  (`EnrollmentPhotoAuditTest`).

### REQ-SEC-07 — Privacy and data minimization
Frames exist only in memory in the vision service. No frames, crops,
or embeddings of non-enrolled people are stored, logged, or sent
anywhere. Failed-quality faces produce metrics (width/score/reason
code) only. Department/program/name leave Laravel only through the
authenticated gallery feed to loopback consumers.
- Acceptance (automated): code-path review items in PRs (no persistence
  calls in `gate-vision/server.py`); payload shape asserted in
  `test_shared_recognition.py`.

### REQ-SEC-08 — Gate authority and the liveness limitation
**Known limitation, explicitly accepted:** the system has *no passive
liveness detection*; a photo/screen of an enrolled person can be
recognized. Therefore recognition is informational/supplementary:
the vision service never opens a gate and never writes access
decisions; Laravel remains the authority (RFID/QR + face factor).
This limitation must stay documented (README, Cameras page copy).
- Acceptance (manual + docs): copy present in `CamerasView.vue`
  ("never opens a gate") and `gate-vision/README.md`; no gate-opening
  code paths in `gate-vision/` (grep-verifiable in review).

### REQ-SEC-09 — Network exposure
The vision service binds to 127.0.0.1 only. Camera stream URLs must be
private LAN/loopback addresses (`PrivateStreamUrl` rule), enforced on
create/update and again defensively in the vision service.
- Acceptance (automated): `CameraSourceTest` (public/ftp URLs rejected);
  `validate_stream_url` in `gate-vision/server.py`.

## Known gaps (not yet enforceable — backlog, in priority order)

1. **Branch protection unverified:** requiring green CI to merge `main`
   is a manual GitHub setting; until enabled, REQ-SEC-01…09 rely on
   reviewer discipline. (Owner: repo admin; one-time, one setting.)
2. **No secret-scanning in CI:** add a `gitleaks`-style job so
   REQ-SEC-03 becomes machine-enforced instead of manual grep.
3. **No formal threat model:** spoofing (photo attack), insider misuse
   of identity viewing, and gallery exfiltration are handled by design
   controls above but not yet documented as a threat register.
4. **Dependency vulnerability scanning absent:** `composer audit` /
   `npm audit` as CI jobs (report-only first, then gating).
5. **Token/session lifetimes** (recognition tokens, Sanctum sessions)
   are implemented but not yet specified with explicit maximum values
   in this document — to be pinned down in the first revision after
   approval.

## Traceability summary

| Requirement | Primary enforcement | Verified by |
|---|---|---|
| REQ-SEC-01 | Policy + payload stripping | Pest + pytest |
| REQ-SEC-02 | Secret header + HMAC tokens | Pest + code |
| REQ-SEC-03 | Encrypted casts, no-commit rules | Pest + review |
| REQ-SEC-04 | Gallery query + fetch contract | pytest (`test_gallery`) |
| REQ-SEC-05 | `SecurityLogService` | Pest |
| REQ-SEC-06 | Validator + vision gates + dedup | Pest + pytest |
| REQ-SEC-07 | Stateless vision design | Review + pytest |
| REQ-SEC-08 | Architecture (Laravel authority) | Docs + grep review |
| REQ-SEC-09 | Loopback bind + LAN-only URLs | Pest + pytest |
