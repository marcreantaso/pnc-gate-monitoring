# Handoff
- Date: 2026-12-17
- Branch: `feat/population-snapshots-schedule`
- Task: implement next items 2–3 from the roadmap — real population history from snapshots, and the required scheduled operations (plus CI). No UI redesign.
- Root cause: n/a (feature work). Population chart estimated backwards from gate flow; only one scheduled command existed.

## Files changed

- Population history: migration `000011` (`presence_snapshots`, unique `recorded_at`), `PresenceSnapshot` model, `presence:snapshot` command (hourly, idempotent per hour, counts real `presence.is_inside` rows), `ReportService::populationReport` now reads snapshots per bucket and returns `inside: null` for hours/days with no snapshot (never estimated), `source: presence_snapshots`; Reports page labels it "hourly snapshots" with a "No data yet" state and chart gaps (`spanGaps: false`).
- Scheduled operations (`routes/console.php`): `presence:snapshot` hourly; `security:prune-retention` nightly 03:30; new `audit:verify-scheduled` nightly 03:45 (raises a critical `audit_chain_broken` alert on failure); new `backup:database` daily at `BACKUP_HOUR` (default 2, Asia/Manila) via mysqldump with `MYSQL_PWD`, pruning dumps older than the new `backup_retention_days` setting (default 7). README documents `schedule:work` and the backup settings.
- Settings: `backup_retention_days` added to `SettingsService`, `UpdateSettingsRequest`, frontend types/service/Settings page.
- CI: `.github/workflows/ci.yml` (Pest on sqlite via existing `phpunit.xml`; frontend `npm ci`, test, lint, build).
- Tests: `PopulationSnapshotTest` (idempotent hourly snapshot from real presence; null-gap report, no estimation).

## Verification results

- PHP lint OK; migration applied on dev MySQL; `schedule:list` shows all five tasks with correct next-run times; `presence:snapshot` wrote one row from real presence.
- `backup:database` produced a 40 KB dump and pruned 0 (test dump deleted afterwards; `/storage/backups` gitignored).
- Pest: 23 passed (incl. 2 new population tests) on MySQL with a backup taken before and restored after; audit chain OK.
- Vitest: 12 passed. Frontend build + lint pass.
- No colours, spacing, layout or component structure changed apart from the population label/empty-state and the one Settings input using existing components.

## Open issues

- Nothing merged into `main` yet (stack of branches); user merges since agents must not commit to `main`.
- Real gate controller driver still an unconfigured stub; no real hardware/camera/gateway tests.
- Reverb must run in production for live updates (verified earlier in Phase 5).

## Next step

Merge the branch stack into `main` (user action), then deploy with `schedule:work` (or cron `schedule:run`) and `queue:work` running.

## Commands to run

```bash
php artisan migrate
php artisan schedule:work
php artisan test
npm --prefix gate-frontend test && npm --prefix gate-frontend run build
```
