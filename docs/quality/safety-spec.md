# Safety specification (ISO/IEC 25010 — Safety)

Status: **draft for approval**. Companion: [25010 gap map](25010-map.md),
[security-spec.md](security-spec.md) (REQ-SEC-08 is the enforcement side).

## Principles

A face label is an *informational hint*, never an actuation signal.
The worst failure is a wrong name presented as fact; the second worst
is a system that cannot be understood by its operators. Both are
treated as safety defects, not cosmetic issues.

## Requirements

### REQ-SAFE-01 — Never present an unverified identity as fact
Names render only after quality gates + cosine threshold + margin +
3-of-5 vote (REQ-INT-01). Ambiguous or weak evidence degrades to
`Checking`/`Unknown`/`Too far`, never to a best guess. Two tracks
confirming the same person collapse to one label (higher similarity
keeps it).
- Acceptance (automated): matcher voting/dedupe tests in
  `gate-vision/tests/`; live rule stated in `AGENTS.md`
  ("prefer Unknown over a guess").

### REQ-SAFE-02 — Recognition cannot actuate anything
The vision service opens no gates and writes no access decisions;
Laravel's `AccessDecisionService` with RFID/QR factors is the sole
authority. A vision outage must degrade to "no labels", never to
"auto-allow".
- Acceptance (review): no gate-control code paths in `gate-vision/`;
  degraded gallery/models surface as `unknown` states, tested by
  health/degraded handling (REQ-REL-04).

### REQ-SAFE-03 — Spoofing limitation is disclosed, not hidden
No passive liveness exists; a printed photo or phone screen of an
enrolled person can be recognized. This is stated in the README,
vision README, and Cameras page copy, and face recognition must not
be the sole factor for any new gate policy without revisiting this spec.
- Acceptance (manual): limitation text present in all three places;
  any future "face-only gate" proposal must amend this spec first.

### REQ-SAFE-04 — Privacy-preserving failure modes
On any error (unknown person, bad quality, service failure), the
system stores and transmits *less* data, never more: no frames, crops,
or embeddings of non-enrolled people are persisted (REQ-SEC-07), and
error messages shown to operators contain no biometric data.
- Acceptance (automated/review): stateless vision design; log review
  under REQ-SEC-03.

### REQ-SAFE-05 — Human override stays obvious
Operators can instantly stop recognition, revoke/replace credentials,
suspend users, and delete/reset face profiles from the existing UI;
destructive face operations require backup (REQ-REL-05) and are audited
(REQ-SEC-05).
- Acceptance (automated): Pest tests for credential/profile actions
  and reset flow; manual check of Cameras stop control.

## Known gaps

1. **No formal hazard analysis** (e.g. misidentification at a crowded
   gate, operator over-trust of green labels). This spec records the
   mitigations; a one-page hazard log is the planned next artifact.
2. **Residual spoofing risk accepted** per REQ-SAFE-03 — mitigations
   (attended gates, RFID/QR factors) are procedural, not technical.
3. **No periodic safety review cadence** defined yet; propose annual
   or per-camera-change review of this spec alongside recalibration.
