# Handoff

- Date: 2026-12-16
- Branch: `fix/logo-dark-mode`
- Task: remove the white box around the seal next to “PnCGA” in the header in dark mode.
- Root cause: (a) white pixels baked into `university-crest.png` — RGBA but fully opaque (alpha 255–255, corners `(255,255,255,255)`); header wrapper sets no background.

## Files changed

- `public/images/university-crest-transparent.png` — new; corner flood-fill (near-white ≥243) only, interior seal white preserved, original untouched.
- `src/components/PnCgaBrand.vue` — line 8 references the transparent asset.
- `AGENTS.md`, `README.md`, `HANDOFF.md` — created; see [README.md](README.md), [AGENTS.md](AGENTS.md).

## Verification results

- Corner alpha `[0, 0, 0, 0]` (Pillow); interior white sample `(255,255,255,255)`.
- Final asset composited on dark `--surface`/`--surface-2`, light `--surface` at 32px, 64px, 128px: no white box/fringe beyond the seal’s silver rim; light mode matches `main`.
- Header component no longer references the old asset (favicon and unrouted `LoginView.vue` intentionally left on the original).
- `npm run build` + `npm run lint` pass; only the pre-existing >500 kB chunk warning (identical on unmodified `main` code).
- `git diff main` on header/tokens shows only the `PnCgaBrand.vue` asset line; no sidebar component or `--sidebar` token exists.

## Open issues

- `uc-logo.png`/`uc-logo-light.png` (login) still have baked backgrounds — not touched.
- Real-browser DPR check not performed; evidence is Pillow composites at equivalent sizes.

## Next step

Review and merge `fix/logo-dark-mode`.

## Commands to run

```bash
git add gate-frontend/public/images/university-crest-transparent.png gate-frontend/src/components/PnCgaBrand.vue gate-frontend/AGENTS.md gate-frontend/README.md gate-frontend/HANDOFF.md
git commit -m "fix(ui): transparent logo in dark mode"
git push -u origin fix/logo-dark-mode
```
