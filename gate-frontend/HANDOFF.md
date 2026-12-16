# Handoff
- Date: 2026-12-16
- Branch: `fix/polish-real-data`
- Task: polish — remove all fake data/simulations, real-data states, pagination, Asia/Manila display times, a11y/focus polish, dead-code removal, boot-only seeding.
- Root cause: n/a (polish). Seeded demo student/logs/embeddings, simulated gate driver + heartbeats, and demo credentials existed alongside real pipelines.

## Files changed

- Deleted: `DemoSeeder`, `SimulatedGateController`, `SimulateHeartbeats` command, dead `LoginView.vue`, duplicated `services/auth.ts` (auth store now uses the single `gateApi` service).
- `GateSystemSeeder` rewritten boot-only: settings defaults + one initial admin from `SEED_ADMIN_*` env (no admin created without `SEED_ADMIN_PASSWORD`); no students/gates/logs.
- Simulation removal: provider always binds real driver, `SIMULATE_HARDWARE` env/config removed, driver options `real` only, migration `000009` converts existing gates to `real` and adds report/search indexes; UI shows honest “Not connected” (camera tile) and gate-command `failed` status. `SendGateCommand` dispatch failures no longer break the decision response (logged; job retries/status remain).
- Gates: `POST /gates` create endpoint + Add Gate form (gates are created in the UI now, not seeded).
- Pagination: monitoring logs, people list, alerts, security-logs (backend `page`/`per_page` + meta; frontend pagers). Asia/Manila: frontend `formatDateTime` (Intl, Asia/Manila) used in monitoring/enrollment/alerts/cameras/heartbeats; `AccessLogResource` returns ISO timestamps. **Do not set `APP_TIMEZONE` on an existing database** — audit-chain hashes embed tz-formatted timestamps and would break (verified); backend stays UTC, UI converts for display.
- Polish: loading/empty states (Monitoring, Enrollment), busy-disabled submits (Gates card, Cameras forms, alerts actions), aria-labels + focus borders on raw inputs, README credentials/simulated wording removed.

## Verification results

- PHP lint OK; migration `000009` applied on dev MySQL (drivers → real). Boot-seeder check: gate/student counts unchanged after `db:seed` with env password.
- Pest: 16 passed — run against MySQL after mysqldump backup, dev DB restored afterward (counts + audit chain re-verified: 104 rows OK).
- Vitest: 11 passed. Frontend build+lint pass. Headless load of :5173 renders login (no console errors).
- Step-1 grep rerun over src/app/seeders/config/routes/vision/README: no mock/dummy/fake/lorem/Math.random/demo/simulated remains except legitimate “samples” counts (face samples, camera samples), one explanatory README sentence, and test fixtures under `tests/` (disposable DBs, not runtime).

## Open issues

- Real gate controller driver is an unconfigured stub that fails loudly (command status `failed`); a hardware protocol + unit must be supplied and tested on site before `driver=real` gates can open.
- No real cameras/gateway/Reverb/vision runtime tested; tiles show “Not connected” until RTSP + gateway are configured.
- Fresh-boot UI will be empty (no gates/students) by design until the admin creates real records.
- All prior branches remain unmerged into `main`.

## Next step

Merge the branch stack into `main`, seed a clean database with a real initial admin, create real gates/cameras, and test against actual hardware.

## Commands to run

```bash
php artisan migrate --seed   # requires SEED_ADMIN_PASSWORD in .env
php artisan test
npm --prefix gate-frontend test && npm --prefix gate-frontend run build
```
