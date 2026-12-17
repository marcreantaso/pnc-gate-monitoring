# Handoff
- Date: 2026-12-17
- Branch: `feat/database-cleanup`
- Task: Phase 4 — database cleanup tooling only. Backup taken; purge implemented dry-run-first; nothing deleted from the dev database by the agent.
- Root cause: n/a. Dev DB contains smoke/demo rows from verification sessions (users 2,5,6,7; duplicate gates 3,4; demo/smoke cameras 1,2; 22 smoke alerts).

## Files changed

- `gate-backend/app/Console/Commands/PurgePrototypeData.php` (new): `data:purge-prototype` prints per-table counts and deletes **only** with `--force` inside one transaction; refuses `--force` in production; never touches reference data (lowest-id gates, settings, roles, env admin) or `security_logs`. Identifies prototype users (example.com / 2026-90% / ADMIN002 / GRD001), duplicate gates, demo+smoke cameras, smoke events (incl. snapshot files), seeded credential values, smoke face profile for user 2302510, and smoke-window rule alerts.
- `gate-backend/tests/Feature/PurgePrototypeTest.php`: dry-run deletes nothing; `--force` purges prototype rows while keeping reference data + audit chain.
- `gate-frontend/README.md`: purge commands documented under Backup and restore (dry-run default).

## Verification results

- Backup (mysqldump, --single-transaction): `/tmp/opencode/pre-purge-backup-20261217-084725.sql`, 111,483 bytes, sha256 `3011261fd68ae281234709fd3c068445b80fce267936c1e9594dde8be1e776e8`.
- Dry-run on dev DB: camera_events 1, face_profiles 1, credentials 7, presence 4, idempotency_keys 0, access_logs 1, alerts 22, cameras 2, gates (duplicates) 2, users 4. Counts unchanged after dry-run.
- Pest purge tests: 2 passed (dry-run no-op; force keeps reference + security_logs). Dev DB restored from backup after tests; `audit:verify` OK (129 rows, hash unchanged).

## Open issues

- **`--force` has NOT been run on the dev database** — awaiting the user's explicit go-ahead after confirming the backup above (or their own fresh mysqldump). The command refuses production entirely.
- Alerts criterion (smoke-window types) currently matches all 22 dev alerts — correct for this dev DB, review on any other database before forcing.
- Phase 5 verification and population snapshots remain open.

## Next step

User confirms backup, then runs `php artisan data:purge-prototype --force` themselves (or explicitly instructs otherwise), then Phase 5.

## Commands to run

```bash
ls -lh /tmp/opencode/pre-purge-backup-20261217-084725.sql
php artisan data:purge-prototype            # dry run (default)
php artisan data:purge-prototype --force    # deletes prototype rows only — backup first
php artisan audit:verify
```
