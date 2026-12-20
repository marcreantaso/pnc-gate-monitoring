# Handoff — merge Reantaso into fix/camera-lifecycle

## What changed

- Merged `origin/Reantaso` into `fix/camera-lifecycle` (never main).
- `gate-vision/server.py`: kept Reantaso multi-source capture
  (SourceCapture/SourceManager, URL validation, rotation/mirror,
  `/sources/open`, `/sources/test`) and merged in the lazy lifecycle:
  sources register without opening, open on first client
  (`acquire`), release 10s after the last client (`release` timer),
  `stop_all()` on SIGINT/SIGTERM/`atexit`.
- Deleted single-camera globals (`latest_frame`, `capture_lock`,
  zero-arg `open_capture`, `camera_open`, `client_connected/`disconnected)`;
  all call sites now use per-source acquire/release.
- `/sources/test` returns the live frame when the device is already
  held instead of opening it twice. Config change stops the old capture.
- `useFaceApi.ts`: camera-first via `useCamera`, models load lazily
  in background (Reantaso intent + single-stream guarantee).
- Added `gate-vision/tests/test_lifecycle.py` (fake capture factory).

## Verification (2026-12-20)

- No conflict markers repo-wide; `py_compile` + pyflakes clean.
- `pytest gate-vision/tests` — 24 passed.
- Live webcam: no holder before clients; opens on WS connect;
  2 clients → close 1 stays on, close 2nd releases after ~10s;
  SIGINT with client connected releases and exits;
  `/sources/test` ok from live frame; public IP rejected;
  10 start/stop cycles clean, `lsof /dev/video*` no Python holder.
- Frontend build + lint + 13 Vitest pass; backend Pest 36 passed.

## Open issues

- Running service previously came from `~/Documents/pnc-gate-monitoring`;
  restart it from this updated checkout.
- Phase 3 fat-controller refactor still pending (see AGENTS.md rules).

## Next step

Review the fix/camera-lifecycle PR, then merge to main.
