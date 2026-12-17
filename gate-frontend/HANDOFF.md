# Handoff
- Date: 2026-12-17
- Branch: `feat/realtime-data`
- Task: Phase 3 — real-time data: save-then-broadcast events, terminal heartbeats (15s), scan idempotency, unified useRealtime with reconnect polling/refetch.
- Root cause: n/a (phase work). Events existed for access/alerts/camera-events but no gate/camera status events, no idempotency, no terminal heartbeat sender, no reconnect state/refetch.

## Files changed

- Backend: migration `000010` (`idempotency_keys`); `IdempotencyService` (completed responses replayed, RETRY not stored); scan/verify wired through it in `GateTerminalController` (per-user key). New `GateStatusChanged`/`CameraStatusChanged` events dispatched from `HeartbeatService` only when effective status flips (and on maintenance toggle); saved-then-broadcast ordering preserved (access events already afterCommit).
- Terminal heartbeat: `terminal` device type allowed; Gate Terminal page POSTs every 15s and on gate change; terminal heartbeats excluded from gate-online derivation.
- Frontend: `services/realtime.ts` rewritten as a registry (single Echo, subscribe/unsubscribe, connection status); new `useRealtime` composable (live → refetch on event; reconnecting/unavailable → poll every 5s; refetch on reconnect; tracks last event id); wired into Dashboard, Monitoring, Gates, Cameras views and the alerts bell (App) with a “Reconnecting…” pill under the topbar. Monitoring/alerts stores’ own polling removed. Terminal store generates scan/verify idempotency keys (reused on in-attempt retries, cleared on reset); API sends `Idempotency-Key` header.
- Docs: README now lists `queue:work` and `reverb:start` as required processes. Simulator remains flag-gated (`SIMULATE_HARDWARE`, default off) from Phase 2.

## Verification results

- PHP lint OK; migration applied on dev MySQL. Pest: 19 passed incl. new RealtimeIdempotency tests (scan replay same token + single audit row; verify replay single access log; gate-status event only on flip). DB backed up before Pest and restored (audit chain OK, 129 rows).
- Vitest: 12 passed incl. new useRealtime fallback test (polls 5s when unavailable, stops cleanly). Frontend build+lint pass.
- Headless Chromium: login page renders on fresh servers (both running, 200s, no console errors).
- Simulator grep: only flag-gated simulator + UI tag remain intentionally.

## Open issues

- Reverb server not run live in verification (needs REVERB_APP_* keys + `php artisan reverb:start`); socket path verified by unit/e2e logic only, polling fallback is the default in dev.
- Refetch-on-reconnect replays current DB state via store loads (last event id tracked but endpoints not yet `after_id`-filtered).
- Phase 4 purge still pending user approval of the Phase 1 candidate list (backup first).
- Population history still flow-estimated (no presence snapshots).

## Next step

Proceed with Phase 4 (database cleanup) only after backup confirmation; do not run purge without explicit approval.

## Commands to run

```bash
php artisan migrate
php artisan reverb:start   # terminal A (required for live updates)
php artisan queue:work     # terminal B (required for gate commands)
php artisan audit:verify
npm --prefix gate-frontend test && npm --prefix gate-frontend run build
```
