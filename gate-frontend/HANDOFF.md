# Handoff
- Date: 2026-12-16
- Branch: `feat/access-pipeline`
- Task: Phase 3 — cheapest-first decision pipeline with liveness, per-gate/user-type factors, schedules, queue gate command with ack, broadcast event, OVERRIDE procedure, access-log filters/drawer/PDF.
- Root cause: n/a (feature phase). Pipeline had no liveness, schedule, factor config, queue, or override.
## Files changed
- Backend: migrations `000004` (gate_factors, access_schedules, access_overrides; access_logs duration_ms/factors/is_override/gate_command_status) + `000005` (jobs/failed_jobs); `AccessDecisionService` reworked (token→credential→status→permission→schedule→direction→liveness→face, transactional log+presence+security event, duration_ms, after-commit queue+broadcast dispatch); `SendGateCommand` job (3 tries, backoff, ack status); hardware interface + simulated/real drivers (`SIMULATE_HARDWARE`); `AccessDecided` broadcast event + broadcasting config (log driver until Phase 6 Reverb); override endpoint (distinct approver admin + password re-check, reason required); gate factor/schedule endpoints; monitoring filters (date/credential) + server PDF export (audit-logged).
- Frontend: blink liveness challenge (`useLiveness`, EAR over landmarks), terminal wiring (liveness required from scan response), `OverridePanel` (subject, reason, approver+password), monitoring date/credential filters, details drawer (factors/duration/command status), Export PDF button.
## Verification results
- PHP lint OK; migrations applied on dev MySQL OK; fresh-DB migrate still unverified (local privileges).
- HTTP smoke: factor PUT 200; scan reports livenessRequired; verify without liveness → RETRY/LIVENESS_FAILED; with liveness → GRANTED/FACE_MATCHED, durationMs present, gate command `acknowledged` (sync queue); future-window schedule → SCHEDULE_DENIED; override by distinct approver → GRANTED/OVERRIDE; PDF export starts `%PDF`; filtered logs OK.
- `audit:verify` chain OK (55 rows). Frontend build+lint pass.
- Bugs found+fixed: broadcasting config bracket; seeded face embeddings in dev DB encrypted under an old key (MAC invalid) — cleared dev profiles and re-enrolled via API (fresh seeds unaffected).
## Open issues
- Broadcast event dispatches via `log` driver; real Reverb transport/client is Phase 6 (terminal still polls monitoring).
- Liveness is blink-only browser challenge — documented limitation, not presentation-attack proof.
- Real gate controller driver is a stub that fails loudly; only simulated driver tested. No real hardware tested.
- Prior branches unmerged into `main`; dev DB contains smoke-test data (students, approver ADMIN002, schedules logic rows removed).
## Next step
Proceed with Phase 4 (gates) on `feat/gates` after merging prior branches.
## Commands to run
```bash
php artisan migrate
php artisan queue:work
php artisan audit:verify
npm --prefix gate-frontend run build
```
