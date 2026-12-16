# Handoff
- Date: 2026-12-16
- Branch: `feat/people-credentials`
- Task: Phase 2 — students (program/year/section, activate/deactivate, CSV import/export/template, access history), credential lifecycle with signed QR, face enrollment quality checks.
- Root cause: n/a (feature phase). People had no student fields or CSV; QR values were static unsigned strings; no revoke/replace.
## Files changed
- Backend: migration `000003` (student fields; credentials `revoked_at`/`replaced_by_id`, value widened to 512), `database/templates/students-import.csv`, `StudentCsvService` (template/export/import with row-by-row report), `StudentsController` (template/export/import endpoints, exports audit-logged), `SignedQrService` (HMAC-signed `v1.` QR payloads, legacy plain QR still accepted), credential revoke/replace + user status toggle endpoints, scan-time signed-QR validation, face embedding quality rule (range + non-constant), new security event types.
- Frontend: `StudentCsvTools` component (template/export/import + report), EnrollmentView student fields, activate/deactivate, credential status/revoke/replace, access-history list per person, browser face quality gate (score/box size), store/service/types wiring.
## Verification results
- PHP syntax OK; migration applied on dev MySQL OK. Fresh-DB migrate still unverified (local MySQL user cannot create a test database).
- HTTP smoke (seeded admin): template 200 with exact header; import 200 with imported=[student] and row errors for duplicate + bad email; export contains imported row; student fields BSCS/3/A persisted (fixed missing `$fillable` found by smoke).
- Signed QR: issued `v1.` token scans 200; tampered token 404; replace revokes old (scan 404) and issues new signed (scan 200); revoke → scan 404.
- Constant face embedding rejected 422. Deactivate → suspended. History filter by user_id 200.
- `audit:verify` chain OK (32 rows). Frontend `npm run build` + `npm run lint` pass (pre-existing chunk warning only; fixed face-api nested detection typing).
## Open issues
- Legacy plain QR values remain accepted for backward compatibility; signed only for newly issued/replaced QR credentials.
- Dev DB contains smoke-test students/security-log rows.
- Prior branches (`fix/logo-dark-mode`, `feat/access-control-audit`) still unmerged into `main`.
## Next step
Proceed with Phase 3 (access pipeline and logs) on `feat/access-pipeline` after merging prior branches.
## Commands to run
```bash
php artisan migrate
php artisan audit:verify
npm --prefix gate-frontend run build
```
