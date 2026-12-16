# Handoff
- Date: 2026-12-16
- Branch: `feat/sidebar-layout`
- Task: convert horizontal top-nav buttons into a PinnaCle-style left sidebar (layout/navigation only; no page content, routes, API, or business-logic changes).
## Files changed
- `src/components/layout/AppTopbar.vue` (new): seal + PnCGA brand, user ID | role, hamburger (right group), bell with badge, theme toggle, profile menu/sign-out.
- `src/components/layout/AppSidebar.vue` (new): seal header block ("Gate Access and Monitoring System" + role), nav rows with lucide icons, active/hover states, collapsed rail with tooltips, mobile drawer.
- `src/components/layout/navItems.ts` (new): single NAV_ITEMS array (label, route, icon, roles) in Dashboard→Settings order.
- `src/App.vue`: shell restructure only — signed-in layout is topbar + sidebar + scrollable main (existing content width preserved); signed-out renders RouterView full-screen as before. Collapsed state persisted in localStorage; mobile drawer closes on overlay tap/route change.
- `src/assets/styles/tokens.css`: --sidebar-* tokens (bg/border/text/icon/hover/active) in both themes, derived from existing brand greens; no hard-coded colors in components.
- `src/components/PnCgaBrand.vue`: brand-suffix spans tagged so the topbar can hide the suffix on narrow screens (no visual change otherwise).
- `package.json`/`package-lock.json`: lucide-vue-next added (project had no icon library; existing inline SVGs retained for bell/avatar).
- `tests/sidebar.test.ts`: expanded labels/order, collapsed rail accessible names, role filtering.
## Verification results
- `npm run lint`, `npm run build` pass; Vitest 11 passed (4 files) incl. 3 new sidebar tests.
- Headless Chromium screenshots verified: desktop expanded dark (deep-green sidebar, faint border, active row highlight, seal with no white box), desktop collapsed icon rail, mobile drawer open with dim overlay, light theme sidebar. Login page unchanged.
- Hamburger on desktop persists collapsed state in localStorage; mobile drawer closes on route change (code path; overlay tap verified visually in shot).
## Open issues
- PinnaCle LMS itself was not accessible for pixel comparison; layout follows the written spec (250px, dark green, 1px faint-green border, row spacing).
- All prior phase branches remain unmerged into `main`.
## Next step
Merge `feat/sidebar-layout` stack into `main` in order and re-check on a real phone viewport.
## Commands to run
```bash
npm --prefix gate-frontend run dev   # http://localhost:5173
npm --prefix gate-frontend test
npm --prefix gate-frontend run build
```
