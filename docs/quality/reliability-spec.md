# Reliability specification (ISO/IEC 25010 — Reliability)

Status: **draft for approval**. Companion: [25010 gap map](25010-map.md),
[security-spec.md](security-spec.md) (REQ-SEC-04 is the enforcement side
of REQ-REL-01).

## Requirements

### REQ-REL-01 — Gallery refresh never loses a good gallery silently
Successful empty gallery clears recognition; failed/invalid fetch
keeps the previous gallery; invalid rows are rejected, never stored.
- Acceptance (automated): `gate-vision/tests/test_gallery.py`
  (empty vs failure vs malformed vs all-invalid).

### REQ-REL-02 — Identity state cannot go stale
Confirmed labels expire after repeated Unknown checks; Unknown resets
pending switches; tracks coast through ≤2 missed detections and
expire after 30 missed frames; a new track never inherits an expired
identity (REQ-SEC-08 context).
- Acceptance (automated): `gate-vision/tests/test_matcher.py`
  (crossing, occlusion coast, expiry, Unknown interruption tests).

### REQ-REL-03 — Camera sources fail soft and recover
Sources open lazily on first client, release after idle delay,
reconnect with backoff, and report readable offline reasons.
One camera's failure never blocks others (independent `SourceCapture`
state per source).
- Acceptance (automated): `test_shared_recognition.py`,
  `test_lifecycle.py`, `test_sources.py`, `test_preflight.py`.

### REQ-REL-04 — Degraded is visible, never silent
Missing models → `/health` reports `degraded` with the reason;
missing secret → gallery fetch failure is logged and previous gallery
kept; enrollment against a down vision service fails with a readable
error and writes no partial profile.
- Acceptance (automated): health payload shape; enrollment error path
  in `FaceEmbeddingTest` (vision-rejection test).

### REQ-REL-05 — Backups before destructive operations
`faces:reset` (command and API) requires a successful
`backup:database` first (MySQL via mysqldump; sqlite via backup API)
and aborts on backup failure. Backups are pruned by retention setting.
- Acceptance (automated): `FaceDuplicateTest` faces:reset test
  (green since the sqlite backup support landed with CI fix `f906407`).

## Known gaps

1. **Gallery fetch timeouts observed** in service logs under load
   (10 s timeout, previous gallery kept correctly). Frequency is not
   measured/alerted; if it grows, raise timeout or slim the payload.
2. **No uptime monitoring/alerting** for backend, vision, or cameras;
   detection is manual (`/health`, Cameras page states).
3. **Backup scheduling is manual** (`BACKUP_HOUR` exists in config;
   no verified automated schedule runbook yet).
4. **No failure-injection tests** (killing backend mid-refresh, camera
   drop mid-stream) — current evidence is unit + live manual checks.
