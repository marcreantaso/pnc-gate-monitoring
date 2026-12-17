# Handoff
- Date: 2026-12-17
- Branch: `fix/remove-prototype-data`
- Task: Phase 2 — remove/replace prototype items; every widget backed by MySQL APIs; simulator only behind SIMULATE_HARDWARE with visible tag.
- Root cause: n/a (phase work). Audit found one true prototype (stored gate `online` flag), UTC-vs-Manila aggregate bucketing, 90s heartbeat threshold, and no default seeder chain.

## Files changed

- Seeders: `ProductionSeeder` (reference only — Main/Back Gate records, settings defaults, env-based initial admin) now runs via new default `DatabaseSeeder`; old `GateSystemSeeder` removed. `demo:seed` artisan command creates clearly-marked demo students/camera via `UserFactory` and refuses in production; factories/Faker confined to tests + demo command.
- Simulator restored behind flag: `SimulatedGateController` + `gates:simulate-heartbeats` (refuses unless `SIMULATE_HARDWARE=true`, .env.example default false); provider binds simulated only then; UI shows Simulated tag/option and Record Simulated button again.
- Gate status derived from heartbeats: `GateResource.online` + dashboard `activeGates` use `HeartbeatService::gateOnline()` (controller heartbeat preferred, **45s** stale threshold). `POST /gates` already existed from polish.
- Aggregates: `ReportService` today/hour/day buckets computed in Asia/Manila over UTC-stored timestamps (PHP-side conversion); zero-filled buckets retained.
- Pagination: monitoring logs, people list, alerts, security-logs (`page`/`per_page` + meta; frontend pagers). Dates formatted Asia/Manila via shared helper. Loading/empty states (Monitoring, Enrollment), busy-disabled submits (Gates card, Cameras), aria-labels + focus borders on raw inputs, Reports empty texts.
- Dispatch safety: failed gate-command dispatch no longer breaks a granted decision response (job status/retry unchanged).

## Verification results

- PHP lint OK (deleted-file lines excluded). `db:seed` now runs ProductionSeeder (gates/students counts unchanged on dev DB). `gates:simulate-heartbeats` correctly refuses with flag off.
- HTTP smoke: gates list shows derived `online=false` (no fresh heartbeats — honest), dashboard aggregates 200, pagination meta correct on monitoring/users/alerts.
- Pest: 16 passed (MySQL, DB backed up beforehand and restored; audit chain OK 123 rows). Vitest: 11 passed. Frontend build+lint pass.
- Step-1 grep rerun (production paths): only legitimate `samples` counts, the `SIMULATE_HARDWARE`-gated simulator, and test fixtures remain.

## Open issues

- Phase 3 gaps remain: no `GateStatusChanged`/`CameraStatusChanged` events, no terminal 15s heartbeat sender, no idempotency keys, no unified `useRealtime` composable/reconnect state/last-id refetch; Reverb server still not run live.
- Population history is still estimated backwards from current presence + granted flow (no presence snapshots yet).
- Real gate driver remains an unconfigured stub (fails loudly = `failed` command status); no real hardware tested.
- Phase 4 purge candidates (from Phase 1 queries) untouched pending approval + backup.

## Next step

Proceed with Phase 3 (real-time data) after approval.

## Commands to run

```bash
php artisan migrate --seed
php artisan audit:verify
npm --prefix gate-frontend test && npm --prefix gate-frontend run build
```
