# PnCGA Gate Access — Frontend

Web frontend for the PnC Gate Access system: admin login, gate terminal (barcode scan + face verification), face enrolment, and access monitoring for the University of Cabuyao gates. It talks to the Laravel backend in `../gate-backend/`; see [AGENTS.md](AGENTS.md) for agent rules and [HANDOFF.md](HANDOFF.md) for current task state.

## Run

Backend must be serving at `VITE_API_BASE_URL` (default `http://localhost:8000`), then from this directory:

```bash
printf 'VITE_API_BASE_URL=http://localhost:8000\n' > .env
npm install
npm run dev            # http://localhost:5173 (PORT env var overrides)
npm run build          # production build
npm run lint           # tsc --noEmit
```

Open **https://localhost:5173** in the browser — that is the website. `localhost:8000` is the Laravel API only (no website UI there). Always run frontend commands from this `gate-frontend/` directory — there is no root workspace; `npm ci` must run here, where `package-lock.json` lives.

If the page is blank/white: stop both dev servers, restart them as above, and hard-refresh the browser (Ctrl+Shift+R). A long-running dev server with a stale tab can show a blank page after dependencies change; check the browser Console/Network tabs and the Vite terminal for errors if it persists.

## HTTPS and phone camera enrollment

Phones only allow camera access on a secure origin, so the dev server runs HTTPS when certificates exist:

```powershell
powershell -ExecutionPolicy Bypass -File ../scripts/make-cert.ps1   # once, or after your LAN IP changes
npm run dev    # https://localhost:5173, and https://<lan-ip>:5173 from other devices
```

Vite proxies `/api`, `/sanctum` and `/broadcasting` to Laravel (`127.0.0.1:8000`), `/app` to Reverb (`8080`) and `/vision` to the OpenCV service (`8765`), so one HTTPS origin serves everything and only port 5173 needs to be reachable from the phone. Without `certs/` the server falls back to HTTP (camera then only works on localhost).

First visit on a phone: copy `certs/dev-cert.crt` to the phone and trust it once (Android: Settings → Security → Install a certificate → CA certificate; iPhone: install the profile, then Settings → General → About → Certificate Trust Settings → enable full trust), then open `https://<lan-ip>:5173`.

The face enrollment card has these camera sources:

- **This device (phone camera)** — the camera of the device running the browser (front/back flippable). It is opened only after pressing **Enable Camera**; the browser then asks for permission. On phones this opens a full-screen face scanner (vertical oval guide, live quality checklist, eye button to hide/show the menu); the captured sample is embedded server-side by gate-vision `/embed`.
- **Laptop Web Camera / configured cameras** — streamed from the OpenCV service (desktop default).

Troubleshooting: no permission prompt → the page isn't served over HTTPS; permission denied → allow camera for the site in the browser settings and reload; camera busy → close other apps or tabs using it. The consent checkbox must be ticked before a sample can be captured.

E2E (from the repo root, dev server running): `tests/enrollment-camera.spec.ts` drives the whole flow with a fake camera. It needs `FAKE_FACE_VIDEO` set to a Y4M video that contains a face, and skips otherwise.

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
# OpenCV face service (required for enrollment/terminal face embeddings + camera recognition; see gate-vision/README.md):
cd ../gate-vision && python3 -m venv .venv && . .venv/bin/activate && pip install -r requirements.txt && export VISION_INTERNAL_SECRET=<same value as backend .env>  # then download YuNet+SFace models into models/
python3 main.py             # YOLO_ENABLED=false (default): OpenCV only, nothing YOLO loads
npm run build               # from gate-frontend/
```

### iPhone as a camera source

Only the OpenCV service opens cameras, so a phone works by giving the service a stream URL (Cameras → Add Camera → source “Stream URL (IP camera or phone)”):

1. Put the iPhone and the laptop on the **same network** (home Wi-Fi works; campus Wi-Fi often blocks device-to-device traffic — use the phone’s hotspot there). Reserve a DHCP lease for the iPhone if your router allows it, so its address stays stable.
2. Install an iPhone app that serves a camera stream over the LAN (MJPEG or RTSP) **or** pushes to a local MediaMTX — verify the specific app’s store listing at install time; start it and note the URL it shows (for example `rtsp://192.168.1.50:554/stream1` or `http://192.168.1.50:8080/video`). Never paste real camera passwords into chat/tickets; the URL is stored encrypted and masked in the UI.
3. iPhone settings: Auto-Lock → Never while streaming, orientation locked, H.264 (not HEVC), 1280×720, plugged into power, Low Power Mode off.
4. In PnCGA: Cameras → Add Camera → **Stream URL**, paste the URL, set Rotation/Mirror if needed, click **Test connection** (pass/fail + resolution + fps + preview). Save, then use the camera in Enrollment (source selector) or the live recognition view. If the phone locks, drops off Wi-Fi, or sleeps, the service shows “Camera offline” and reconnects automatically when it returns — the laptop webcam keeps working independently.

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

- Face detection/recognition models are from the OpenCV Zoo: YuNet (`face_detection_yunet_2023mar.onnx`, **MIT**) and SFace (`face_recognition_sface_2021dec.onnx`, **Apache-2.0**). Model files are downloaded locally into `gate-vision/models/` and are **never committed** (SHA-256 in `gate-vision/README.md`).
- YOLO (Ultralytics, **AGPL-3.0**) is **disabled by default** (`YOLO_ENABLED=false`); the legacy worker in `gate-vision/yolo_worker.py` runs only when the flag is explicitly set. No InsightFace models are used anywhere in this project.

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
- Keep `YOLO_ENABLED=false` unless the AGPL-3.0 obligations of the legacy YOLO worker are accepted; no InsightFace models are used. Never show a face name without verification — “Unknown” preferred over a guess.
- Run `composer audit` and `npm audit` regularly and update dependencies.
