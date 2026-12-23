# Agent Instructions

Run steps and access decision order: [README.md](README.md). Current task state: [HANDOFF.md](HANDOFF.md).

## Stack

- Vue 3 + TypeScript + Vite + Tailwind CSS v4 (`gate-frontend/` in the monorepo); Laravel backend in `../gate-backend/`.
- Pinia stores, Vue Router, `@vladmandic/face-api` for liveness/presence hints in the browser; face embeddings are computed server-side by the OpenCV service in `../gate-vision/`.

## Structure

- `src/pages/` routed pages, `src/views/` feature views, `src/layouts/`, `src/components/`.
- `src/composables/`, `src/stores/`, `src/services/`, `src/router/`, `src/assets/styles/tokens.css`.
- Brand assets in `public/images/`; face-api models in `public/models/`.

## Design source

- The `main` branch is the design reference — do not change colours, spacing, typography, layout, or component structure beyond the task.
- Theme via `data-theme` on `<html>` (`src/composables/useTheme.ts`); all colours from CSS custom properties in `src/assets/styles/tokens.css`.

## Code standards

- Smallest diff that fixes the cause; match existing patterns; no new dependencies unless the task requires them.
- Brand images must have transparent backgrounds, and no CSS filters or blend modes may be applied to them.
- When stripping an image background, flood-fill from the corners only — never remove a colour globally from inside a seal.

## Forbidden

- `filter: invert`, `mix-blend-mode`, hard-coded colours, or a coloured plate/badge behind a logo.
- Resizing, recolouring, or redrawing the seal or wordmark text.
- Committing to `main`; staging files outside the task scope.
- Never commit vendor, node_modules, or .env, and check the staged file count before every commit.
- Never show a name on the camera view without verification (threshold + margin + 3-of-5 vote); prefer “Unknown” over a guess.
- YOLO stays off unless `YOLO_ENABLED` is explicitly set; the default (`false`) must load no YOLO/ONNX detection models and write no `camera_events`.
- Never commit models (`.onnx`/`.pt`), venvs, or `.env` files — they are local-only and gitignored.
- Only the OpenCV service (`gate-vision`) opens server-side cameras; pages consume its stream. Exception: face enrollment may open the camera of the device running the browser (phone camera), only after an explicit user action - never automatically, and always with the browser permission prompt.
- Stream URLs must be private LAN addresses (`rtsp://`/`http://` to RFC1918/loopback/mDNS only) — public addresses are rejected.

## Verify before done

- Re-search for the old class, style, and asset path — zero references in changed code.
- For transparent assets, check corner alpha is 0; visually check light and dark themes.
- `npm run build` and `npm run lint` pass with no new warnings; `git diff main` touches only in-scope files.
