# Maintainability specification (ISO/IEC 25010 — Maintainability)

Status: **draft for approval**. Companion: [25010 gap map](25010-map.md),
[security-spec.md](security-spec.md). Source rules: root `AGENTS.md`
(this spec formalizes them; where they conflict, `AGENTS.md` wins until
this spec is approved).

## Principles

1. One canonical stack, no duplicates: Laravel 11 + MySQL backend,
   Vue 3 frontend, one Python/OpenCV vision service.
2. Every behavior change is small, grouped, revertible, and proven by
   tests in CI before it reaches `main`.
3. Knowledge lives in the repo (specs, README, HANDOFF), not in chat
   history — a fresh clone must be operable from the documents alone.

## Requirements

### REQ-MNT-01 — Single canonical stack
Exactly one backend/frontend; MySQL is the only database; no second
app, Firebase/Supabase/Gemini, or parallel server may be introduced.
- Acceptance (review): repo tree contains only `gate-backend/`,
  `gate-frontend/`, `gate-vision/` as services; `AGENTS.md` single-
  backend rule cited in PRs. Manual check per PR.

### REQ-MNT-02 — Layered, thin controllers
Controllers are thin: Form Request → one service → API Resource.
Domain logic lives in `gate-backend/app/Services`; authorization in
policies; enums are backed enums. Vision logic splits pure rules
(`matcher.py`, unit-testable without hardware) from I/O (`server.py`).
- Acceptance (review + tests): PR diff inspection; Pest/pytest suites
  exercise services and pure functions directly.

### REQ-MNT-03 — One home for thresholds and settings
Cosine threshold/margin have one source (`config/gate.php`, mirrored
to vision env); face-quality constants live in `matcher.py`;
per-camera overrides are DB columns, never code edits. No scattered
hard-coded thresholds.
- Acceptance (review): grep for threshold literals outside the
  designated homes in PR diffs. Exception: documented defaults next
  to their single definition.

### REQ-MNT-04 — Stable API contract
Paths, methods, and response fields stay stable unless a spec/PR
explicitly approves a change; additive fields (e.g. `department` in
the gallery payload) are backward compatible.
- Acceptance (automated): Pest feature tests assert response shapes
  (`assertJsonPath` on gallery, users, cameras); frontend `tsc` lint
  catches contract drift in types.

### REQ-MNT-05 — Tests gate every change (CI)
Backend Pest, vision pytest, frontend Vitest + `tsc` lint + production
build run in CI (`.github/workflows/ci.yml`) on every push to `main`
and every pull request. A change to recognition, enrollment, matching,
or tracking ships with regression tests. **Coverage only grows:**
tests are added with features, never deleted to make CI pass.
- Acceptance (automated): three CI jobs green (verified 2026-12-22,
  run on `f906407`); test counts at last verification — Pest 65,
  pytest 74, Vitest 20. *Gap:* branch protection requiring these
  checks on `main` is a manual GitHub setting, still unverified
  (see security-spec backlog #1).

### REQ-MNT-06 — Documentation freshness
Behavior changes update the owning doc in the same commit:
`gate-vision/README.md` for the pipeline, root `README.md` for setup,
`HANDOFF.md` kept ≤40 lines as the current-state summary. Setup docs
must cover the out-of-repo pieces (model files via `MODELS_DIR`,
their checksums in `gate-vision/README.md`).
- Acceptance (review): PR touches docs when behavior/setup changes.
  *Known gap:* `HANDOFF.md` still contains stale claims (camera
  resolution/fps) — to be rewritten after the live volunteer matrix.

### REQ-MNT-07 — Small, revertible, auditable commits
Commits are small and grouped by category; the staged file count and
a no-secrets check are reported before each commit; direct commits
to `main` only when explicitly requested; no force-push or history
rewrites without approval; merged branches are deleted.
- Acceptance (process evidence): commit history on `main` (grouped
  feat/fix/test commits); branch list after cleanup contains only
  long-lived branches (`main`, `Reantaso`, `Ocharan`,
  `Valinado/frontendOnly`).

### REQ-MNT-08 — Formatting and hygiene enforced by tooling
PHP is formatted with Laravel Pint; frontend passes `tsc --noEmit`;
Python compiles clean. Lockfiles (`composer.lock`,
`package-lock.json`) are committed; dependency changes are deliberate
single-purpose commits. Secrets, `.env`, `vendor/`, `node_modules/`,
model files, and venvs are never committed (see REQ-SEC-03).
- Acceptance (automated): CI lint/build jobs.
  *Gap:* Pint is not installed in dev or CI yet, so PHP formatting is
  manual-style only — backlog item below.

### REQ-MNT-09 — Debuggability without leaking data
Diagnostics expose measured, non-sensitive signals (resolutions,
process-time p50/p95, queue counters, quality reason codes); logs
support diagnosis without names, embeddings, frames, or credentials
(REQ-SEC-03/07). `/health` reports model/gallery/source state.
- Acceptance (automated): diagnostics keys asserted via vision tests;
  manual check of log output when diagnosing camera issues.

## Known gaps (backlog, in priority order)

1. **Branch protection unverified** — REQ-MNT-05 is enforced by
   convention, not yet by GitHub settings (shared with security backlog #1).
2. **Pint absent** — install as dev dependency + CI `--test` check so
   REQ-MNT-08 is machine-enforced for PHP.
3. **HANDOFF.md stale** — rewrite after the live matrix (REQ-MNT-06);
   until then treat its hardware claims as historical.
4. **Duplicated identity-payload construction** in `server.py`
   (two sites) — extract one helper next time that code is touched.
5. **No coverage measurement** — setup-php runs `coverage: none`;
   add a coverage report (informational first) before setting any
   percentage ratchet. Counts above are the current ratchet floor.
6. **Fresh-clone friction** — model download/`MODELS_DIR` steps exist
   in `gate-vision/README.md` but should be verified by an actual
   clean-clone run once (docs-only verification task).

## Traceability summary

| Requirement | Primary enforcement | Verified by |
|---|---|---|
| REQ-MNT-01 | AGENTS.md + review | Repo tree |
| REQ-MNT-02 | Code structure | Pest + pytest |
| REQ-MNT-03 | Single-definition rule | Review/grep |
| REQ-MNT-04 | Contract tests | Pest + `tsc` |
| REQ-MNT-05 | CI three jobs | GitHub Actions |
| REQ-MNT-06 | Same-commit docs rule | Review |
| REQ-MNT-07 | Commit/branch hygiene | Git history |
| REQ-MNT-08 | Tooling (Pint pending) | CI lint/build |
| REQ-MNT-09 | Diagnostics design | pytest + logs |
