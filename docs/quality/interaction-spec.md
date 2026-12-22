# Interaction capability specification (ISO/IEC 25010 — Usability)

Status: **draft for approval**. Companion: [25010 gap map](25010-map.md),
[security-spec.md](security-spec.md) (REQ-SEC-01 is the enforcement side
of REQ-INT-04). "User" means gate operators, administrators, and
enrolling staff — not data subjects, who do not interact with the UI.

## Principles

1. The camera view never guesses: every face shows its honest state.
2. A verified label is the only place a name appears, and only for
   permitted roles.
3. Missing data is omitted, never rendered as `null`, `-`, or blanks.

## Requirements

### REQ-INT-01 — Honest state for every face
Every detected face is in exactly one visible state: verified
(recognized after threshold + margin + 3-of-5 vote), `Too far` (below
the effective minimum face width, with measured px), `Checking`
(gates/voting in progress), or `Unknown` (checked, no match).
- Acceptance: state text derived from detection `state`/`tooFar` in
  `FaceLabelOverlay.vue`; vision-side states produced and tested in
  `gate-vision/tests/test_matcher.py` (voting, quality gates) and
  `test_shared_recognition.py`.

### REQ-INT-02 — Verified label content (three lines, no ID)
A verified face shows, in order: full name (bold, ellipsis-truncated
at label width), program if non-empty, department if non-empty.
The student ID number never appears on the label; it remains in the
payload and in the admin diagnostics line only. Department names
longer than the label width shorten to their code (text before a
separator); the full value is available on hover.
- Acceptance: `FaceLabelOverlay.vue` rendering rules; payload carries
  `department` (REQ-SEC-04 chain, asserted in
  `test_shared_recognition.py` dedupe test); manual check on the
  Cameras page with an enrolled volunteer.

### REQ-INT-03 — Non-verified faces stay minimal
`Too far` shows the measured width; `Checking`/`Unknown` show the
single state word. A face in profile or not sufficiently frontal
shows its box only — no label text. Identity text (name/program/
department) is never rendered for non-verified faces.
- Acceptance: overlay profile rule (`quality.frontal === false` →
  box only); vision quality reasons in `matcher.quality_assessment`.

### REQ-INT-04 — Role-appropriate visibility, stated in the UI
Users without identity permission see boxes and states only (enforced
by REQ-SEC-01). The Cameras page panel states in plain text that
recognition is on, that it never opens a gate, and who can see names.
- Acceptance: notice text in `CamerasView.vue` ("Recognition is on.
  Names are visible only to users with identity permission…");
  session-state pill (connecting/running fps/offline/unauthorized);
  diagnostics toggle visible to admins only.

### REQ-INT-05 — Layout integrity at any size or face count
Labels are drawn on a canvas scaled to the displayed tile size.
Coordinates respect contain/cover fitting (letterbox/crop mapping).
Placement tries right → left → below the box and nudges until it
does not overlap previously placed labels or the tile edge. Font
size scales with displayed image width (clamped readable).
- Acceptance: mapping math in `FaceLabelOverlay.vue` (ResizeObserver
  sizing, fit-aware transform); manual check with 8+ faces and in a
  maximized tile. *Gap:* no automated canvas/overlap tests yet
  (layout logic is inline in the component; extract pure functions
  before unit-testing — backlog below).

### REQ-INT-06 — Enrollment guidance is measured, not decorative
The enrollment checklist shows live measured values with thresholds
(face size, sharpness, frontal pose, brightness, lighting), an oval
positioning guide, a camera selector (webcam default; stream cameras
listed), distance guidance (≈1.5–2.5 m facing the camera) for stream
cameras, and an explicit consent checkbox gating capture.
- Acceptance: `FaceEnrollmentCard.vue` checklist driven by
  `useEnrollmentStream` detection quality; consent gate in capture
  handler; REQ-SEC-06 covers the server-side consent requirement.

### REQ-INT-07 — Operational clarity on the Cameras page
Session states are explicit (connecting / running with fps / camera
offline / unauthorized / error), start/stop is a single control,
selecting a camera tile shows its recognition feed, and leaving the
page cleans up the stream (`pagehide`).
- Acceptance: `CamerasView.vue` session-state handling; manual check
  on camera disconnect (offline state, no frozen stale label).

### REQ-INT-08 — Accessibility basics (current floor)
State is conveyed by text **and** colour (never colour alone);
colours come from theme tokens (`--success`, `--warning`,
`--text-muted`, …) so dark/light themes both apply; label text uses
theme text/surface colours against footage.
- Acceptance (manual): both themes checked on the Cameras page.
  *Gaps:* canvas text is not exposed to assistive technology;
  department full-text is hover-only (unavailable on touch/keyboard);
  minimum font clamp is 9px at small tiles. Backlog below.

## Known gaps (backlog, in priority order)

1. **No user testing** with operators/students yet — REQ-INT-01…08 are
   verified by developers against the running system only. A moderated
   enrollment + camera-monitoring session is the cheapest real evidence.
2. **Canvas accessibility:** add an offscreen/aria text equivalent of
   the current labels (or DOM fallback) so screen readers can announce
   states; expose full department text without hover.
3. **Overlap logic untested:** extract placement/mapping into pure
   functions and unit-test (contain/cover, collision nudging,
   truncation) in Vitest (see gap map §4).
4. **Settings discoverability:** per-camera recognition settings are
   API/DB-only today; operators cannot see effective values in the UI
   beyond diagnostics. Show effective detect width / min face width
   in the camera edit form when that form is next touched.

## Traceability summary

| Requirement | Primary enforcement | Verified by |
|---|---|---|
| REQ-INT-01 | Vision states + overlay text | pytest + manual |
| REQ-INT-02 | Overlay label rules | Manual + payload tests |
| REQ-INT-03 | Profile box-only rule | Manual + quality tests |
| REQ-INT-04 | REQ-SEC-01 + notice copy | Pest/pytest + manual |
| REQ-INT-05 | Canvas placement/mapping | Manual (tests backlog) |
| REQ-INT-06 | Enrollment card checklist | Manual + Pest |
| REQ-INT-07 | CamerasView session states | Manual |
| REQ-INT-08 | Theme tokens, text+colour | Manual both themes |
