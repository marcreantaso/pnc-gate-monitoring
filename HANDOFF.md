# Handoff: recognition session pipeline

## What changed (branch feat/recognition-session)

- `gate-vision/matcher.py`: constant-velocity Kalman smoothing per
  track (`_KalmanBox`), tracks coast through 2 missed detections,
  `best_match` returns the margin, `quality_gate` takes brightness.
- `gate-vision/server.py`: brightness gate on HSV V (min 40);
  diagnostics (`cos`, gap, quality values) only for admin sessions
  with `diagnostics=1`; coasted tracks included; `process_frame`
  runs via `asyncio.to_thread` so the socket loop never blocks.
- `gate-frontend`: `FaceLabelOverlay` maps frame coordinates onto the
  letterboxed or cropped image (ResizeObserver) and can show
  diagnostics; `CamerasView` has session states
  (connecting, running with fps, camera offline, unauthorized),
  STOP, `camera_id` of the shown camera, `pagehide` cleanup, and an
  admin-only diagnostics toggle; `CameraTile` shows the same overlay.
- `gate-vision/README.md`: "Recognition pipeline" table, thresholds,
  and the liveness limitation.
- Tests: Kalman coasting, brightness gate, single-student match.

## Verification

- pytest gate-vision: 27 passed; pyflakes clean.
- Browser (Chromium, dev server): panel showed RUNNING at 2.5 fps,
  face box drawn, verified label "2302510 / Marc Gian R. Reantaso",
  STOP returned to idle.

## Open issues

- 8 cycles/s and 300 ms latency targets are not reachable while the
  2-core laptop decodes the 4K HEVC camera; measured ~2.5-6 fps.
- OpenCV has no passive liveness check (photos can pass).

## Next step

Manual matrix (3 enrolled people, distances, dim light, glasses,
two faces, phone photo) on real hardware, then merge.
