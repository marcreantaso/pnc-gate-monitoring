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
