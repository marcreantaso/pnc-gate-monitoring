# PinnaCle Gate Firestore Security Specification

## 1. Data Invariants
1. **Verified Identity**: No write operation is permitted unless `request.auth != null && request.auth.token.email_verified == true`.
2. **Role Authority**: Admin privileges are verified strictly via `request.auth.token.email == 'reantasomarcgian@gmail.com' && request.auth.token.email_verified == true` or existence of `/admins/{uid}`. Guard and Registrar privileges are verified via `/staffRoles/{uid}`. Self-assigned roles are forbidden.
3. **PII Isolation**: Campus user email addresses are stored in `/campusUsers/{campusUserId}/private/contact` (readable only by owner or Admin/Registrar). Visitor phone numbers and presented IDs are stored in `/visitors/{visitorId}/private/identity` (readable only by Admin/Guard/Registrar).
4. **Master Gate Integrity**: Subcollections (`credentials`, `private`) verify `exists(/databases/$(database)/documents/campusUsers/$(campusUserId))` or `visitors/$(visitorId)`.
5. **Immutable Audit Logs**: `/accessLogs/{logId}` entries cannot be updated or deleted by non-admins; `recordedByUid == request.auth.uid` and `createdAt == request.time` are enforced on creation.
6. **Terminal State Locking**: Resolved alerts (`status == 'resolved'`) and completed/cancelled visitor passes (`status in ['completed', 'cancelled']`) cannot be mutated except by `isAdmin()`.
7. **Zero Unbounded Arrays & Strict Keys**: Every create/update validates exact key allowlists (`hasAll` + `hasOnly`), string lengths, numeric ranges, and `^[a-zA-Z0-9_\-]+$` IDs.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unauthenticated Access Log Forgery**: Unauthenticated client attempts `create` on `/accessLogs/log_1` -> `PERMISSION_DENIED`.
2. **Unverified Email Spoof**: Signed-in user with `email: 'reantasomarcgian@gmail.com'` and `email_verified: false` attempts `update` on `/systemSettings/config` -> `PERMISSION_DENIED`.
3. **Self-Assigned Admin Escalation**: Student creates `/admins/{uid}` or sets `/staffRoles/{uid}.role = 'admin'` -> `PERMISSION_DENIED`.
4. **Shadow Field Injection**: Guard creates `/visitors/vis_99` with an extra ghost key `isApprovedByAdmin: true` -> `PERMISSION_DENIED`.
5. **ID Poisoning**: Staff attempts `create` on `/campusUsers/bad$$id!@#` or 300-char ID -> `PERMISSION_DENIED`.
6. **PII Blanket Read**: Student lists `/campusUsers/{other}/private/contact` -> `PERMISSION_DENIED`.
7. **Visitor PII Scraping**: Student reads `/visitors/{id}/private/identity` -> `PERMISSION_DENIED`.
8. **Log Tampering**: Guard attempts `update` or `delete` on `/accessLogs/105` -> `PERMISSION_DENIED`.
9. **Terminal State Bypass**: Guard attempts to reopen a `resolved` alert in `/alerts/12` -> `PERMISSION_DENIED`.
10. **Immutable Timestamp Forgery**: Staff creates `/accessLogs/106` with backdated client `createdAt` instead of `request.time` -> `PERMISSION_DENIED`.
11. **Value Poisoning**: Staff updates `/systemSettings/config` setting `strictThreshold: "invalid-string"` -> `PERMISSION_DENIED`.
12. **Blanket Query Scraping**: Student runs unfiltered `list` on `/alerts` or `/visitors` -> `PERMISSION_DENIED`.
