# Handoff
- Date: 2026-12-20
- Branch: `fix/realtime-connection` (from `main` @ `5cd6ce5`, stack already merged)
- Task: Fix “Reconnecting…” banner + Active Gates 0/2 / Camera Availability 0% (approved Phase 5).

## Root cause
Frontend had no `VITE_REVERB_*` in `gate-frontend/.env` (Echo never created, status stuck on `reconnecting` forever); Reverb wasn’t running; backend default broadcast driver was `log` with no `reverb` connection. Gates 0/2 was a correct zero (no fresh heartbeats); Camera 0% was `0/0` rendered as a real percentage.

## Files changed
- `gate-backend/config/broadcasting.php` — added `reverb` connection (pusher driver, existing `REVERB_*` options). `.env.example`: `BROADCAST_CONNECTION=reverb`.
- `gate-backend/app/Services/HeartbeatService.php` — `Cache::forget('dashboard.summary')` on record.
- `gate-frontend/src/services/realtime.ts` — statuses `connecting`/`offline` added; missing key → `offline` immediately; socket failure → `offline` after 15s + one console warning with reason; `enableRealtime()`/`disableRealtime()` gate Echo on auth; callbacks register before Echo exists; no double-attach on recreate.
- `gate-frontend/src/composables/useRealtime.ts` — unavailable → `offline` (polls 5s); polling on connecting/reconnecting/offline.
- `gate-frontend/src/App.vue` — banner same styling: `Reconnecting…` only while retrying, then “Live updates off. Refreshing every 5 seconds.”; watches `auth.user` to enable/disconnect realtime.
- `gate-frontend/src/views/DashboardView.vue` — subscribes to `.gate.status_changed` + `.camera.status_changed`; camera card shows “No cameras” when `total === 0`.
- `gate-frontend/tests/useRealtime.test.ts` — offline/polling/live-refetch cases. `README.md` — required processes incl. `queue:work --sleep=1`.
- Local only (gitignored): `gate-frontend/.env` got matching `VITE_REVERB_*`; backend `.env` got `BROADCAST_CONNECTION=reverb`. Restart Vite after env changes.

## Verification (browser + raw WS, Reverb/queue restarted with new env)
1. Banner hidden with Reverb running — PASS (handshake HTTP 101).
2. Reverb stopped — `Reconnecting…` at ~1s, “Live updates off…” at ~16s, polling continued (summary requests kept arriving) — PASS.
3. Reverb restarted — recovered + refetched — PASS (~24s worst case, pusher backoff).
4. Test scan (terminal API scan+verify, `GRANTED/FACE_MATCHED`) on dashboard — PASS at 1.4s, no refresh.
5. Controller heartbeat curl-equivalent → Active Gates 1/2 — PASS at ~1.0s.
- Pest 23 passed; Vitest 13 passed; lint + build pass. Test users/scans removed by restoring the pre-test DB backup; audit chain re-verified (32 rows OK).

## Open issues
- Real gate-controller protocol/unit still needed (`RealGateController` stub records `failed`); no real cameras/gateway yet.
- Reverb recovery after a stop can take up to ~25s (pusher reconnect backoff); polling covers the gap.

## Commands to run
```bash
php artisan reverb:start          # terminal A
php artisan queue:work --sleep=1  # terminal B
npm --prefix gate-frontend run dev
```
