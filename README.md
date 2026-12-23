# PnCGA Campus Gate Access and Monitoring

Web-based campus gate entry/exit and monitoring with multi-factor
barcode, QR, and RFID credentials plus 1:1 facial authentication.

## Folder map

- `gate-backend/` — Laravel 11 API (the only backend), MySQL.
- `gate-frontend/` — Vue 3 + TypeScript app (the only frontend).
- `gate-vision/` — Python OpenCV face service (embeddings, camera recognition).

## Run

Backend (PHP 8.3, Composer, MySQL 8), from `gate-backend/`:

```bash
cp .env.example .env   # set DB_* and SEED_ADMIN_PASSWORD; keep .env out of git
composer install
php artisan key:generate
php artisan migrate:fresh --seed
php artisan serve      # API on http://localhost:8000
php artisan queue:work --sleep=1
php artisan reverb:start
```

Frontend, from `gate-frontend/` (backend must be serving first):

```bash
printf 'VITE_API_BASE_URL=http://localhost:8000\n' > .env
npm install
npm run dev            # https://localhost:5173 (see gate-frontend/README.md for phone access)
```

Single process (built app served by Laravel at http://localhost:8000):

```bash
cd gate-frontend && npm run build   # output goes to gate-backend/public/app
cd ../gate-backend && php artisan serve
```

Vision service: see `gate-vision/README.md` (OpenCV only by default;
`YOLO_ENABLED=false`).

## Access decision order

`AccessDecisionService::verify` in `gate-backend/app/Services/`:

1. Attempt token valid (60s cache TTL from scan).
2. Credential valid and active.
3. Person active.
4. Access schedule allows this gate/time, when configured.
5. Direction matches presence (`IN` requires outside, `OUT` requires inside).
6. Liveness passed (when the gate requires the face factor).
7. Face match within configured thresholds (`FaceMatchService`).
8. Write `access_logs` row and update `presence`.
