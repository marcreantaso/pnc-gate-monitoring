# Handoff
- Date: 2026-12-16
- Branch: `feat/access-control-audit`
- Task: Phase 1 — admin-only access control, tamper-evident security_logs, rate limiting, settings page, retention/audit commands.
- Root cause: n/a (feature phase). Roles were admin/guard with no endpoint policies; no security audit log existed.
## Files changed
- Backend: `security_logs`+`settings` migration (also demotes legacy `guard` users to role=null), `SecurityEventType`, `SecurityLog`/`Setting` models, `SecurityLogService` (SHA-256 chain, canonical JSON), `SettingsService`, 7 policies, `SettingsController`/`SecurityLogController`, `UpdateSettingsRequest`/`LogExportRequest`, `audit:verify` + `security:prune-retention` commands, rate limiters (api/login/gate), authorize+audit wiring in auth/enrollment/gate/monitoring controllers, thresholds/TTL now read settings, guard removed (enum, seeder, login).
- Frontend: `SettingsView` + `/settings` route/nav, settings store/service/types, admin-only `StaffRole`, monitoring CSV export now logs `data.exported` first and aborts if logging fails.
- Docs: README permission matrix, audit/retention and backup/restore commands; AGENTS rule already present.
## Verification results
- PHP syntax: all changed files `php -l` OK. Migration: `migrate --pretend` OK; additive `migrate` on dev MySQL OK; full `migrate:fresh --seed` unverified (local MySQL user cannot create a test database).
- HTTP smoke (live serve, seeded admin): failed login 401, login 200, settings GET/PUT 200, export-log 201, gate scan 200, security-logs 200, users 200, monitoring 200.
- `php artisan audit:verify`: chain OK (6 rows after smoke). `security:prune-retention`: OK, pruned 0.
- Frontend: `npm run build` OK, `npm run lint` OK (pre-existing chunk-size warning only).
- Bugs found+fixed during verification: missing `AuthorizesRequests` trait, enum-cast role comparisons in policies/requests, microsecond timestamps and MySQL JSON key order in hash canonicalization, legacy guard row breaking enum cast.
## Open issues
- Fresh-database migrate+seed not executed (no CREATE DATABASE privilege locally); run in CI/staging.
- Dev DB security_logs contains smoke-test rows from verification.
- `main` still lacks logo fix, ignore rules, and Phase 1 — merge `fix/logo-dark-mode` first, then this branch.
## Next step
Proceed with Phase 2 (people and credentials) on a new `feat/people-credentials` branch after merging prior branches.
## Commands to run
```bash
php artisan migrate --seed
php artisan audit:verify
npm --prefix gate-frontend run build
```
