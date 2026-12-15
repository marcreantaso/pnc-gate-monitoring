# PinnaCle Gate — Laravel 11 + Vue 3 Architecture

- **Live Preview Runtime (Port 3000)**: Runs the **Vue 3** (`src/*.vue`) SPA served by **Express + Vite** (`server.ts`) with Laravel-compatible `/api/v1/*` routes and **Firebase Firestore + Google Auth** cloud persistence.
- **Laravel 11 PHP Backend (`laravel-backend/`)**: Contains the PHP 8.3 Laravel 11 routes, `AccessDecisionService`, `GateTerminalController`, and MySQL 8 migrations for local PHP/Composer/MySQL deployment:

```bash
cd laravel-backend
composer install
cp .env.example .env
php artisan key:generate
php artisan migrate --seed
php artisan serve
```
