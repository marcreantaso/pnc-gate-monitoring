# Handoff — single-backend consolidation

## What changed

- Worked on `refactor/single-backend` from `origin/main` (25bda21);
  local `main` was 33 commits behind and held stale fragments.
- Backup: branch `backup/pre-refactor` (pushed), tag `pre-single-backend`,
  mirror clone at `/tmp/opencode/pnc-gate-monitoring-mirror.git`.
- One backend remains: `gate-backend/` (Laravel 11 + MySQL).
  `laravel-backend/`, `server.ts`, and the root JS app are gone
  (already absent on origin; verified locally, nothing ported —
  origin `gate-backend` is a superset of both fragments).
- Deleted unreferenced root `public/assets/aistudio/` (20 PNGs).
- Fixed `gate-backend/.env.example`: quoted `SEED_ADMIN_NAME`
  (unquoted value broke dotenv parsing), `APP_DEBUG=false`.
- `phpunit.xml`: `BROADCAST_CONNECTION=log` so tests never broadcast.
- Hardened root `.gitignore` (vendor, `.mysql-run/`, test-results, DB files).
- Root `README.md` / `AGENTS.md` / this file added.

## Verification (2026-12-20, throwaway MySQL on :3307)

- `php artisan migrate:fresh --seed` — 12 migrations pass.
- `php artisan test` — 30 passed (83 assertions).
- Frontend: `npm run lint`, `npm test` (13 passed), `npm run build` — pass.
- Playwright (Chromium): login as ADMIN001 → dashboard → monitoring,
  enrollment, gate terminal screenshots captured OK.
  Note: use `localhost:5173`, not `127.0.0.1` — session cookies are
  scoped to `domain=localhost`, otherwise login fails with 419.

## Open issues

- Fat controllers remain (`EnrollmentController` 256 lines) — Phase 3
  service extraction not done; tests cover behavior, refactor later.
- Historical Firebase blobs exist on other branches (`git log --all`);
  no history rewrite done. Inspect for keys before any rotation decision.
- Root workspace `package.json` + `bun.lock` kept (origin pattern);
  npm is the documented manager in `gate-frontend/`.

## Next step

Review PR for `refactor/single-backend`; merge to `main` when approved.
