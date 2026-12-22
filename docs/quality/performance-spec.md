# Performance efficiency specification (ISO/IEC 25010 — Performance efficiency)

Status: **draft — measurement protocol; numeric budgets pending baseline.**
Companion: [25010 gap map](25010-map.md). Like the functional-suitability
spec, no invented budgets: first measure, then set budgets from evidence.

## Requirements

### REQ-PERF-01 — Every stage is measurable in production
Per source, diagnostics expose: capture resolution/fps, inference and
YuNet resolutions, preview resolution, per-face width/height/score,
processing-cycle duration (p50/p95), embeddings processed, queue
waiting count, and quality-rejected count. Admin diagnostics sessions
receive the same numbers live.
- Acceptance (automated): diagnostics keys produced by
  `SourceCapture.diagnostics` in `gate-vision/server.py`; asserted in
  vision tests where applicable.

### REQ-PERF-02 — Latency is reported as a budget breakdown, not one number
Reports separate: capture fps, face-processing fps, detection latency,
embedding latency, queue wait, and frame→label latency (including the
structural 3-of-5 voting delay: recheck every 5 processing frames at
the configured process interval). Accuracy and throughput are always
reported side by side — a faster setting that cuts accuracy is a
suitability regression (REQ-FUNC-03), not a performance win.
- Acceptance (manual): benchmark report format fixed by this spec;
  populated by the protocol in REQ-PERF-03.

### REQ-PERF-03 — Benchmark protocol (run before any budget is set)
Minimum matrix, on the deployment machine: 1 / 3 / 6 / 8+ faces in
frame, and two simultaneous cameras; record p50/p95 for every
REQ-PERF-02 metric plus CPU and memory. Current evidence fragments
(not a baseline): crowded MISD CAMERA 2 cycle ≈251 ms at up to
8 faces (audit probe); evaluator smoke on derived portraits
≈3.4 images/s (non-campus data — protocol check only, not a budget).
- Acceptance (manual): benchmark report attached to the PR that
  first sets numeric budgets in this spec.

### REQ-PERF-04 — Preview never starves behind recognition
Live preview streaming continues while face processing runs
(processing is interval-capped and embed-capped; preview frames are
the latest-frame-only drop-oldest design). Recognition work is
shed by *waiting* (round-robin priority), never by blocking capture.
- Acceptance (automated): `test_shared_recognition.py` lifecycle
  tests; manual crowded-scene check (8+ faces toggling stream).

## Known gaps

1. **No numeric budgets yet** (REQ-PERF-03 baseline not run on
   deployment hardware with real crowds).
2. **CPU/memory per camera unmeasured** — process-level sampling
   needed during the REQ-PERF-03 run.
3. **Structural latency floor documented, not yet tuned:** process
   interval 0.2 s + 5-frame recheck ⇒ ~2 s minimum to first label.
   Any reduction is a REQ-FUNC-03 decision (accuracy evidence first).
4. **Gallery fetch cost** grows with enrollment count (full payload
   every 30 s); timeout incidents observed — measure payload size vs
   enrolled count during benchmarking.
