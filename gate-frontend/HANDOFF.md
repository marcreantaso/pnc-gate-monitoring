# Handoff
- Date: 2026-12-16
- Branch: `feat/hardening`
- Task: Phase 8 — Pest tests (decision engine, permissions, audit chain), Vitest tests (stores/composables), demo seeder, README setup + security checklist, final handoff.
- Root cause: n/a (hardening phase). No automated tests existed.
## Files changed
- Backend tests: `phpunit.xml`, `tests/TestCase.php`, `CreatesApplication`, `Pest.php`; Feature suites AuditChain (record/verify/tamper/append-only), DecisionEngine (grant, mismatch, inactive, direction, liveness retry, schedule, maintenance, bad token), Permissions (admin allow, student deny, emergency password); Unit SignedQr (sign/validate/tamper). Pest 3 + Mockery dev deps, Tests autoload-dev.
- Frontend tests: `vitest.config.ts`, `tests/terminal.test.ts` (scan→FACE, RETRY stays, GRANTED), `tests/settings.test.ts` (load/save/error), `tests/useTheme.test.ts` (system dark/light). Vitest+jsdom+vue-test-utils dev deps, `npm test` script.
- `DemoSeeder` (marked demo, refuses production; base seed + demo camera/heartbeat).
- README: backend setup steps + security checklist.
## Verification results
- Pest: 16 passed (34 assertions) on MySQL test run (RefreshDatabase against dev DB after mysqldump backup; DB restored, counts and audit chain re-verified identical: 6 users, 98 rows pre-demo-seed).
- Vitest: 3 files, 8 passed. Frontend build+lint pass.
- `DemoSeeder` smoke: creates demo camera + simulated heartbeat with production warning.
- `audit:verify` OK after restore. Fresh-DB migrate still unverified in CI (no pdo_sqlite locally; phpunit.xml defaults to sqlite :memory: for CI).
## Open issues
- Pest execution locally requires MySQL override env (DB_CONNECTION=mysql DB_DATABASE=<disposable>); CI should provide sqlite or a disposable MySQL database.
- Reverb live delivery and vision worker runtime remain unverified (no real gateway/camera/Reverb server run).
- All phase branches (`fix/logo-dark-mode`, `feat/*` x7) are unmerged into `main`; dev DB contains smoke/demo data — merge in phase order and re-seed cleanly for production.
## Next step
Merge branches into `main` in order, run Pest+Vitest+builds in CI, then production hardening review.
## Commands to run
```bash
php artisan test
npm --prefix gate-frontend test
npm --prefix gate-frontend run build
php artisan audit:verify
```
