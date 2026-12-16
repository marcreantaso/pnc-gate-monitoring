# Handoff
- Date: 2026-12-16
- Branch: `fix/blank-page`
- Task: fix blank white page when running the website at localhost:5173.
- Root cause: stale dev server/tab state plus port mismatch — the repo-root `npm run dev` served port 3000 while the frontend (and the opened URL) is 5173, and the long-running Vite from earlier no longer reflected current code/deps. Fresh servers render correctly; no app code was broken.

## Files changed

- `package.json` (root): `dev` script now serves the frontend on port 5173 (same as `gate-frontend` dev), so both entry points open the same URL.
- `gate-frontend/README.md`: Run section now states the exact website URL (5173), that 8000 is API-only, and the restart + hard-refresh recovery for a blank page.
- `gate-frontend/HANDOFF.md`: this file.

## Verification results

- Before fix: old Vite process (started hours earlier) still answered 200 on curl, but the browser tab showed blank; port 3000 (root script) had no server.
- After restart: headless Chromium load of http://localhost:5173 renders the login page (PnCGA / ADMIN LOGIN / sign-in form present in DOM) with no console errors.
- Root `npm run dev` verified: serves the working UI on 5173 (200 + rendered login DOM headless).
- Backend `php artisan serve` on 8000 `/up` 200. Both servers left running.

## Open issues

- If a blank page recurs: restart both servers and hard-refresh (Ctrl+Shift+R); check browser Console/Network and the Vite terminal.
- All phase branches remain unmerged into `main`; merge in order when ready.

## Next step

Hard-refresh http://localhost:5173 and sign in; merge `fix/blank-page` stack into `main` when ready.

## Commands to run

```bash
php artisan serve --host=localhost --port=8000   # from gate-backend/, terminal 1
npm run dev                                       # from repo root or gate-frontend/, terminal 2 → http://localhost:5173
```
