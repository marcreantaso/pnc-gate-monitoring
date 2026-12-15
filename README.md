# Campus Gate Access & Monitoring System

Vue 3 + TypeScript frontend and Laravel 11 + MySQL API for multi-factor Barcode, QR, RFID, and 1:1 facial gate authentication, presence tracking, and polled monitoring.

## Run

```bash
# Frontend + preview API
npm install
npm run dev

# Laravel API + MySQL
cd laravel-backend
composer install
cp .env.example .env
php artisan key:generate
php artisan migrate:fresh --seed
php artisan serve
```

## Decision Order (`AccessDecisionService::verify`)

1. Attempt token valid (60s TTL in Cache)
2. Credential valid and active
3. Person status active
4. Direction matches `presence` (`IN` when outside, `OUT` when inside)
5. Face match within `FACE_STRICT_THRESHOLD` / `FACE_LOOSE_THRESHOLD`
6. Commit `access_logs` row and update `presence`
