# Functional suitability specification (ISO/IEC 25010 — Functional suitability)

Status: **draft — measurement protocol; numeric thresholds pending data.**
Companion: [25010 gap map](25010-map.md). This spec deliberately sets
**no numeric pass thresholds yet**: the calibration dataset does not
exist, and invented thresholds would be worse than none. What is fixed
here is *how* suitability will be measured and the rule for changing
any default.

## Requirements

### REQ-FUNC-01 — Suitability is measured by the production pipeline
Accuracy claims come only from `scripts/evaluate.py` running the real
path per image: signature decode → YuNet detection →
`assess_quality` gates → SFace embedding → cosine threshold **and**
runner-up margin (the same rules as live recognition). Every labeled
image is counted through every stage; failures are reported, never
skipped (detection recall, quality acceptance, rank-1 accuracy,
FAR/FPIR, FNIR, wrong-ID rate, unknown rate, confusion matrix,
per-width-bucket and per-camera breakdowns).
- Acceptance (automated): `gate-vision/tests/test_evaluate.py`
  (counting, decision rule, sweep); evaluator must be runnable from
  the README commands in CI-like fashion (minus model files).

### REQ-FUNC-02 — Test data must be independent and consented
Enrollment and test images come from **different sessions** (testing
on near-duplicates of enrollment photos is leakage and invalidates
results). Subjects are consenting enrolled volunteers plus unenrolled
impostors; enrollment-session images produced by `employees:sync`
must not double as test images unless re-captured independently.
- Acceptance (manual, recorded in the evaluation report): dataset
  provenance note (dates, cameras, distances, lighting) attached to
  every published table. No provenance ⇒ no claim.

### REQ-FUNC-03 — The only legal way to change 0.45 / 0.08 / 80px
Defaults (cosine 0.45, margin 0.08, min face width 80px) change only
when an evaluator sweep on a REQ-FUNC-02 dataset shows the change
reduces FPIR/wrong-ID at equal-or-better FNIR — prioritizing low
false identification over coverage. Until then they are frozen.
Per-camera identity thresholds follow the same rule (REQ-FLEX-02).
- Acceptance (review): calibration PR must attach the evaluator table
  (threshold × margin × width bucket) and update this spec + README.

### REQ-FUNC-04 — Template strategy is decided by data, not preference
Averaged-centroid (current production) vs multi-sample max scoring is
an evaluator `--gallery-mode {centroid|max}` comparison on the same
dataset; the loser is removed from consideration in an ADR.
- Acceptance (manual): ADR in `docs/adr/` referencing the sweep table.

## Known gaps (blocking numeric criteria)

1. **No labeled campus dataset yet** — the live volunteer matrix
   (≥5 enrolled, ≥3 unenrolled; 1.5/3/5 m; angles; back/front light)
   is the prerequisite for every numeric claim in this spec.
2. **MISD CAMERA 2 reality check:** live audit measured face widths
   14–40px (median 23px), 0/1798 ≥80px — under current gates that
   camera yields ~no verifiable recognitions at desk distances.
   Suitability for that camera is therefore primarily a *placement*
   decision (dedicated close gate camera), recorded here so future
   evaluations measure the new camera, not the office wide shot.
3. **Subgroup reporting absent:** evaluator buckets by face width and
   (with `--meta`) camera/lighting; age/sex/accessory (glasses)
   breakdowns are not yet recorded — add tags when the dataset exists,
   never retroactively inferred.
