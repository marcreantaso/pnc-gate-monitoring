# Handoff

- Date: 2026-12-16
- Branch: `fix/logo-dark-mode`
- Task: stop vendor/generated files showing as 5,486 Source Control changes; keep history and the dark-mode logo fix.
- Root cause: Scenario A — `gate-backend/vendor/` (5,455 files) was staged only in the local index; HEAD and all pushed branches/history contain 0 vendor/node_modules files. Root `.gitignore` lacked vendor rules and no per-project `.gitignore` existed.

## Files changed

- `gate-backend/.gitignore`, `gate-frontend/.gitignore`, `gate-backend/bootstrap/cache/.gitignore` — new ignore rules (lockfiles and `.env.example` stay trackable).
- `.gitignore` (root) — ignore stray root `/package-lock.json` created by npm installs.
- `.vscode/settings.json` — watcher/search excludes for vendor, node_modules, storage/logs, dist.
- Laravel scaffold source (28 files: `artisan`, `config/`, `public/`, `app/Providers/`, `bootstrap/providers.php`, `composer.lock`, `storage/**/.gitignore`) — now tracked.
- `gate-frontend/AGENTS.md` — rule: never commit vendor/node_modules/.env; check staged count before every commit.
- `gate-frontend/HANDOFF.md` — this file.

## Verification results

- Local index: 5,486 staged → 0 after mixed reset; restaged by folder (3, then 32, then 33) with no vendor/generated files.
- Fresh clone (`/tmp`, `fix/logo-dark-mode`): status 0 staged / 0 changed before installs; `git ls-files` = 138, none under vendor/node_modules; none in all history.
- KEEP list present in clone: AGENTS.md, README.md, HANDOFF.md; logo asset corner alpha `[0,0,0,0]`; `PnCgaBrand.vue` intact.
- `gate-backend/composer.lock` and `gate-frontend/package-lock.json` tracked; no `.env` tracked (only `.env.example` ever was).
- Fresh clone: `composer install` ✓ (`php artisan --version` works), `npm install` ✓, `npm run build` ✓, `npm run lint` ✓.
- `.git` in fresh clone is 15M, above the ~10M target — legitimate blobs (face models, crest PNGs), not vendor; pack was already 12.7 MiB.

## Open issues

- Root `package-lock.json` reappears on `npm install` at workspace detection; now ignored at root, frontend lockfile unaffected.
- VS Code Source Control emptiness in the clone is unverified headlessly (close all VS Code windows; reopen only `pnc-gate-monitoring`).
- `main` does not yet contain the logo fix, docs, or these ignore rules — merge `fix/logo-dark-mode` when ready.

## Next step

Merge `fix/logo-dark-mode` into `main`, then delete stale local clones.

## Commands to run

```bash
npm --prefix gate-frontend run build
git clone git@github.com:marcreantaso/pnc-gate-monitoring.git
```
