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
