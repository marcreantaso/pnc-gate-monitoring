# Handoff
- Date: 2026-12-16
- Branch: `feat/gates`
- Task: Phase 4 — gate controller settings, device heartbeats, maintenance mode, emergency release; fail-secure default.
- Root cause: n/a (feature phase). Gates had only name/location/static online flag.
## Files changed
- Backend: migration `000006` (gate driver/host/port/relay + maintenance fields; `gate_heartbeats`, `alerts`, `gate_emergency_releases`); `Gate` fields/relations, `GateResource` extended; `GatesController` (list, controller settings, maintenance, heartbeat record/list, emergency release with separate `emergencyRelease` policy ability + password re-entry); `AlertsController` index; `HeartbeatService` (90s stale → offline), `AlertService` (15m dedupe), `gates:simulate-heartbeats` command; pipeline denies `MAINTENANCE_MODE` before liveness/face; emergency release writes critical security log + raises alert, opens via configured driver (503 if unacknowledged).
- Frontend: Gates page (`/gates`) with `GateCard` (controller settings, maintenance, emergency release), `GateHeartbeats` (record simulated heartbeats, effective status), `GateAccessConfig` (factors + schedules UI), gates store; terminal shows maintenance banner/message from gate data; README matrix rows added.
## Verification results
- PHP lint OK; migration applied on dev MySQL OK; fresh-DB migrate still unverified (local privileges). `gates:simulate-heartbeats` recorded 16 (2 gates × 4 devices, dev DB has duplicate seeded gates).
- HTTP smoke: gates list fields OK; controller PUT 200; 4 device heartbeats online; maintenance on → verify DENIED/MAINTENANCE_MODE; emergency wrong password 422; correct password 200 acknowledged+simulated with critical alert raised; alerts list shows it; maintenance restored off.
- Stale heartbeat effective status = offline (unit check via bootstrap). `audit:verify` chain OK (60 rows).
- Frontend build+lint pass (pre-existing chunk warning only).
## Open issues
- Heartbeat ingestion requires admin session (no device-token auth yet — Phase 6/7 device events); simulated command/UI button labelled Simulated.
- Real controller driver remains stub (fails loudly); emergency release on real driver would 503+alert, gate stays closed (fail-secure). No real hardware tested.
- Alerts workflow (ack/resolve/notify) is Phase 6; only raise+list implemented here.
- Prior branches unmerged into `main`; dev DB has duplicate seeded gates and smoke data.
## Next step
Proceed with Phase 5 (dashboard and reports) on `feat/dashboard-reports` after merging prior branches.
## Commands to run
```bash
php artisan migrate
php artisan gates:simulate-heartbeats
php artisan audit:verify
npm --prefix gate-frontend run build
```
