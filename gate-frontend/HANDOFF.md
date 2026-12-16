# Handoff
- Date: 2026-12-16
- Branch: `feat/alerts`
- Task: Phase 6 — alert rules (invalid credential, face, liveness, repeated failures N-in-M, camera offline, missed heartbeats), incident workflow, dedupe, WebSocket + bell + optional email.
- Root cause: n/a (feature phase). Only emergency-release alerts existed; no rules, workflow UI, or notifications.
## Files changed
- Backend: alert settings keys (repeat threshold/window, offline minutes, alert email); `AlertService` classification from access logs + dedupe (15m) + broadcast/mail notify (critical only, failures logged not thrown); `AlertRaised` event on private `alerts` channel; `alerts:check-heartbeats` command scheduled every minute (`routes/console.php` now wired in bootstrap); ack/resolve endpoints with state validation + audit events; liveness/face/invalid/repeated triggers wired into decision pipeline; Laravel Reverb installed (config/reverb.php, channels for gates/alerts admin-only, broadcasting auth via bootstrap).
- Frontend: alerts store (poll 30s + Echo/Pusher subscription when VITE_REVERB_APP_KEY set), bell icon with open-count badge in header, Alerts page (filters, acknowledge, resolve with note), alert settings fields on Settings page.
- Env: REVERB_APP_* / BROADCAST_CONNECTION (backend), VITE_REVERB_* (frontend) added to .env.example files.
## Verification results
- PHP lint OK. Schedule list shows alerts:check-heartbeats every minute.
- HTTP smoke: 3 bad scans → invalid_credential + repeated_failures (critical); liveness fail → liveness_failure; face mismatch → face_failure; aged camera heartbeats + check command → camera_offline/heartbeat_missed; ack 200, resolve 200, re-resolve 422.
- Mail: direct send via AlertNotification appears in laravel.log (subject + recipient); failures during pipeline are caught/logged (fixed wrong Envelope class found by smoke).
- Audit chain OK (94 rows). Frontend build+lint pass.
- Migration: none needed this phase (alerts/settings existed); fresh-DB migrate still unverified (local privileges).
## Open issues
- Reverb server not run/verified live (needs REVERB_APP_* keys + `php artisan reverb:start`); bell falls back to 30s polling when VITE_REVERB_APP_KEY unset.
- Dedupe window is fixed 15 minutes in code (repeat threshold/window themselves are settings).
- Dev DB contains many smoke-generated alerts; prior branches unmerged into `main`.
## Next step
Proceed with Phase 7 (CCTV and live monitoring) on `feat/cctv-monitoring` after merging prior branches.
## Commands to run
```bash
php artisan migrate
php artisan reverb:start
php artisan audit:verify
npm --prefix gate-frontend run build
```
