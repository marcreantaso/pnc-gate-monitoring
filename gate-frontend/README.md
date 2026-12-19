# PnCGA Gate Access — Frontend

Web frontend for the PnC Gate Access system: admin login, gate terminal (barcode scan + face verification), face enrolment, and access monitoring for the University of Cabuyao gates. It talks to the Laravel backend in `../gate-backend/`; see [AGENTS.md](AGENTS.md) for agent rules and [HANDOFF.md](HANDOFF.md) for current task state.

## Run

Backend must be serving at `VITE_API_BASE_URL` (default `http://localhost:8000`), then from this directory:

```bash
cp .env.example .env   # sets VITE_API_BASE_URL=http://localhost:8000
npm install
npm run dev            # http://localhost:5173 (PORT env var overrides)
npm run build          # production build
npm run lint           # tsc --noEmit
```

Open **http://localhost:5173** in the browser — that is the website. `localhost:8000` is the Laravel API only (no website UI there). Running `npm run dev` from the repository root serves the same frontend on port 5173.

If the page is blank/white: stop both dev servers, restart them as above, and hard-refresh the browser (Ctrl+Shift+R). A long-running dev server with a stale tab can show a blank page after dependencies change; check the browser Console/Network tabs and the Vite terminal for errors if it persists.

## Backend setup

From `gate-backend/` (requires PHP 8.3, Composer, MySQL 8):

```bash
cp .env.example .env        # set DB_* and APP_URL; keep .env out of git
composer install
php artisan key:generate
php artisan migrate --seed  # creates settings + one initial admin from SEED_ADMIN_* in .env (set SEED_ADMIN_PASSWORD first)
php artisan serve           # API on http://localhost:8000
php artisan queue:work --sleep=1  # required: gate commands + broadcasts (separate terminal; --sleep=1 keeps live updates within ~2s)
php artisan schedule:work   # required: hourly snapshots, retention, audit check, nightly backup (or a cron running schedule:run every minute)
php artisan reverb:start    # required for live updates: WebSocket server (backend REVERB_* + BROADCAST_CONNECTION=reverb; matching VITE_REVERB_APP_KEY/HOST/PORT/SCHEME in gate-frontend/.env, then restart Vite; UI shows "Reconnecting…" while retrying, then "Live updates off…" and polls every 5s when Reverb is stopped)
npm run build               # from gate-frontend/
```

Gate controllers use the real driver only. Until a controller protocol is configured and tested on the actual hardware, gate commands report as failed/not connected — there is no simulated mode. Cameras likewise show “Not connected” until a real RTSP stream is configured and reachable through the gateway.

## Access decision order

Implemented in `AccessDecisionService::verify` (`../gate-backend/app/Services/AccessDecisionService.php`); first failure decides, and denials are logged:

1. Attempt token valid and bound to this gate and direction — else `DENIED / ATTEMPT_TOKEN_INVALID`.
2. Credential active and its user exists — else `DENIED / CREDENTIAL_INVALID`.
3. User status is active — else `DENIED / USER_INACTIVE`.
4. Presence matches direction (anti-passback: `In` only while outside, `Out` only while inside) — else `DENIED / PRESENCE_MISMATCH`.
5. Face check: no profile → `DENIED / FACE_NOT_ENROLLED`; inconclusive scan → `RETRY` (not logged); match → `GRANTED / FACE_MATCHED` (presence updated); mismatch → `DENIED / FACE_MISMATCH`.

## Permissions

System Administrator (`admin`) is the only role that can log in and manage the system. Students do not log in. Every authenticated endpoint requires `admin` (enforced by policies):

| Endpoint group | System Administrator | Student / other |
|---|---|---|
| `POST /login`, `/me`, `/logout` | Yes (login itself is `admin`-only) | No |
| `GET /monitoring`, access-log exports | Yes | No |
| `/users`, credentials, face enrollment | Yes | No |
| `/gate/scan`, `/gate/verify` (terminal operated by admin) | Yes | No |
| `GET/PUT /settings`, `GET /security-logs`, export logging | Yes | No |
| Gates: controller settings, heartbeats, factors, schedules | Yes | No |
| `POST /gates/{gate}/emergency-release` (separate permission + password re-entry) | Yes | No |

## Audit log and retention

Security events (logins, failed logins, credential and setting changes, device-token events, data exports, footage views from Phase 7) are written to the append-only, hash-chained `security_logs` table. Verify and prune from `gate-backend/`:

```bash
php artisan audit:verify            # recomputes the SHA-256 hash chain; non-zero exit if broken
php artisan security:prune-retention # deletes access_logs older than the retention setting; security_logs are never pruned
```

## Licenses

- YOLO models (Ultralytics) are licensed under **AGPL-3.0** and are used only by the optional `gate-vision/` Python worker — confirm compliance or obtain a commercial license before closed-source/commercial deployment.
- No InsightFace models are used anywhere in this project; face verification uses the bundled in-browser face-api models.

## Backup and restore

Using the MySQL settings from `gate-backend/.env` (never commit `.env`):

```bash
mysqldump -h "$DB_HOST" -P "$DB_PORT" -u "$DB_USERNAME" -p "$DB_DATABASE" > backup-$(date +%F).sql
mysql -h "$DB_HOST" -P "$DB_PORT" -u "$DB_USERNAME" -p "$DB_DATABASE" < backup-$(date +%F).sql
php artisan migrate --force   # after restore, apply any newer migrations
```

Remove prototype/smoke rows (dry-run by default; deletes only with `--force`, never reference data or `security_logs`):

```bash
php artisan data:purge-prototype           # dry run: prints per-table counts, deletes nothing
php artisan data:purge-prototype --force   # delete, in one transaction — only after a verified backup
```

Scheduled maintenance (see `routes/console.php`): `presence:snapshot` hourly, `security:prune-retention` and `audit:verify-scheduled` nightly, `backup:database` daily at `BACKUP_HOUR` (default 2, Asia/Manila) writing dumps to `BACKUP_PATH` (default `storage/backups`) and pruning dumps older than the `backup_retention_days` setting:

## Security checklist

- Set a strong `SEED_ADMIN_PASSWORD` in `.env` before first seeding and change the initial admin password after first login.
- Serve over HTTPS; set `APP_DEBUG=false`, secure session cookies, and a strong `APP_KEY`.
- Keep `.env`, `vendor/`, and `node_modules/` out of git; check the staged file count before every commit.
- Set a strong `VISION_INTERNAL_SECRET`; rotate it and camera/gateway credentials if ever exposed.
- Run `php artisan audit:verify` and `php artisan security:prune-retention` on a schedule (e.g. cron); back up MySQL and test restores.
- Review YOLO (AGPL-3.0) license obligations before commercial use of `gate-vision/`; no InsightFace models are used.
- Run `composer audit` and `npm audit` regularly and update dependencies.
