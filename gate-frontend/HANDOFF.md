# Handoff
- Date: 2026-12-17
- Branch: `feat/realtime-data`
- Task: Phase 3/5 real-time data — status events, idempotent scans, terminal heartbeats, unified useRealtime, reconnect catch-up.
- Root cause: n/a. Prior gaps: no gate/camera status events, no idempotency, no terminal heartbeat sender, no reconnect state; and Echo private-channel auth silently failed (relative auth endpoint + no CSRF header).

## Files changed

- Backend: `idempotency_keys` migration + `IdempotencyService` (completed responses replayed; RETRY not stored); scan/verify use it per user key. `GateStatusChanged`/`CameraStatusChanged` events dispatched only on effective-status flips (heartbeat + maintenance changes). `terminal` heartbeat type; terminal heartbeats excluded from gate-online. Dashboard summary cache: fixed key, 5s TTL, invalidated on every written access log. `broadcasting/auth` added to CORS paths.
- Frontend: `services/realtime.ts` registry (single Echo, subscribe/unsubscribe, status, auth via custom pusher authorizer that reads the fresh XSRF cookie, pusher-js v8 `state_change` `{current}` payload, reconnect watchdog); `useRealtime` composable (live → refetch on event; reconnecting → 5s polling; reconnect refetch; last event id); wired in Dashboard, Monitoring, Gates, Cameras, alerts bell with “Reconnecting…” pill. Terminal store sends `Idempotency-Key` per scan/verify attempt; Gate Terminal posts a 15s terminal heartbeat.
- README: `queue:work` + `reverb:start` documented as required processes.

## Verification results

- Pest 19 passed (idempotent scan replay = same token & single audit row; verify replay = single access log; gate-status broadcast only on flip). Vitest 12 passed. Build + lint pass.
- Browser E2E (headless Chromium, fresh DB + ProductionSeeder, real Reverb): 18/18 checks passed, including empty states on all 9 pages with zero console errors, real scan → GRANTED, dashboard updated in 1.8s without refresh, count persisted after reload, no static JSON/mock requests (1024 requests), “Reconnecting…” pill on Reverb stop, 5s polling catch-up, pill clears and socket reconnects after Reverb restart, Manila-formatted times from UTC-stored rows.
- Dev DB backed up before tests (`~/Documents/pnc-gate-monitoring-backups/`), one test dump per run restored where needed; audit chain re-verified.

## Open issues

- Real gate controller protocol/unit still needed (`RealGateController` stub fails loudly; command status shows `failed`).
- Refetch-on-reconnect reloads current state; endpoints don't yet accept `after_id` filters.
- No real cameras/gateway tried; camera tiles show “Not connected” until RTSP + gateway are configured.
- `main` does not yet contain the branch stack.

## Next step

Merge the branch stack into `main`, then point a terminal at a real gate controller and a camera gateway.

## Commands to run

```bash
php artisan migrate
php artisan reverb:start    # terminal A
php artisan queue:work      # terminal B
php artisan test
npm --prefix gate-frontend test && npm --prefix gate-frontend run build
```
