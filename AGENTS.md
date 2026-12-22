# Agent rules — PnCGA gate monitoring

## Single-backend rule

- Exactly one backend: `gate-backend/` (Laravel 11 + MySQL).
- Exactly one frontend: `gate-frontend/` (Vue 3). `gate-vision/` is the
  only other service (Python OpenCV).
- Never add `laravel-backend/`, `server.ts`, a root JS app, Firebase,
  Supabase, or Gemini code. MySQL is the only database.

## Stack

- Backend: PHP 8.3, Laravel 11, Sanctum, Reverb; Pest tests.
- Frontend: Vue 3 + TypeScript + Vite + Pinia + Vue Router.
- Vision: Python OpenCV service in `gate-vision/`; YOLO off by default.
- Only the OpenCV service opens cameras; sources open on the first client and release after the last.

## Code standards

- Thin controllers: Form Request → one service → API Resource.
- Logic in `app/Services`; backed enums; policies for authorization.
- Thresholds/settings from `config/` or the settings table, one place.
- Keep the API contract (paths, methods, fields) stable unless approved.
- Format PHP with Laravel Pint; run `php artisan test` before done.

## Forbidden

- Second backend, second frontend, or a new database.
- Committing secrets, `vendor/`, `node_modules/`, `.env`, database
  files, `.mysql-run/`, models (`.onnx`/`.pt`), or venvs.
- Committing to `main`; force-push; history rewrites without approval.
- Hard-coded face thresholds scattered in code.
- Never show a name without verification (threshold + margin + 3-of-5 vote); prefer "Unknown" over a guess.

## Before every commit

- Check the staged file count (`git diff --cached --stat`).
- Confirm no secrets or large files are staged.
- Small commits grouped by category; each step revertible.
