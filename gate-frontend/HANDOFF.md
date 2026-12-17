# Handoff
- Date: 2026-12-17
- Branch: `feat/phase5-verify`
- Task: Phase 5 — verify prototype removal + real-time behavior end to end; fix defects found (dashboard cache staleness, broadcasting CORS path, Echo auth endpoint).
- Root cause: n/a (verification phase). Three real defects found by E2E: 60s dashboard cache served stale counts after scans; `broadcasting/auth` missing from CORS paths; Echo v2 pusher auth never sent a CSRF header (relative auth endpoint + no token), so private subscriptions silently failed and “live” updates had actually been polling coincidences.

## Files changed

- `gate-backend/config/cors.php`: added `broadcasting/auth` to CORS paths.
- `gate-backend/app/Services/ReportService.php`: dashboard summary cache now fixed key with 5s TTL (was minute-bucketed 60s).
- `gate-backend/app/Services/AccessDecisionService.php`: invalidates `dashboard.summary` cache on every written access log.
- `gate-frontend/src/services/realtime.ts`: Echo auth endpoint pointed at the API base; custom pusher authorizer reads the fresh XSRF cookie per subscription; correct pusher-js v8 `state_change` payload (`{current}`); watchdog reconnects from disconnected/failed/unavailable states only (never while connecting); Echo rebuilt on `failed`.
- `gate-frontend/HANDOFF.md`: this file. No other code changed in Phase 5.

## Verification results

- Empty DB (migrate:fresh + ProductionSeeder only): login works; all 9 sidebar pages load with honest empty states and zero console errors.
- E2E in headless Chromium against test servers (unique ports/env): real student created → credential + face enrolled → scan/verify GRANTED → dashboard Entries Today updated **without refresh in 1.8s**, persisted after reload. Network capture: 991–1024 requests, zero static JSON/mock.
- Reverb stopped → “Reconnecting…” pill shows, polling (5s) catches the next exit while down; Reverb restarted → pill clears and socket live again.
- Dates render Asia/Manila (Intl) from UTC-stored ISO timestamps; monitoring shows log dates matching Manila conversion.
- Pest: 21 passed (incl. purge + idempotency suites). Vitest: 12 passed. Frontend build+lint pass.
- Dev DB note: the pre-Phase-5 mysqldump was in /tmp and lost in an environment restart; the DB (entirely synthetic smoke data) was reset to migrate:fresh + ProductionSeeder and re-backed-up outside the repo (below).

## Open issues

- Population history still flow-estimated (no presence snapshots).
- Real gate driver remains an unconfigured stub (fails loudly); no real hardware/cameras/gateway/Reverb-in-production tested.
- Phase 4 `--force` purge was never run on the old dev data (that data no longer exists after the reset above); on any other database, follow HANDOFF Phase 4 steps (backup → dry-run → explicit approval).
- Entire branch stack remains unmerged into `main` (diff vs main = 223 files, the full stack).

## Next step

Merge the branch stack into `main` in order; run Pest + Vitest + builds in CI on a disposable database.

## Commands to run

```bash
php artisan migrate --seed
php artisan reverb:start   # required for live updates
php artisan queue:work
php artisan audit:verify
npm --prefix gate-frontend test && npm --prefix gate-frontend run build
```
