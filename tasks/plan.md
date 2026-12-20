# Implementation Plan: Warframe Autobuild → React 19 + TypeScript + Vite

Source: user request 2026-12-20. Stack copied from `C:\Users\Aleja\Documents\Diamond_Scorer`:
React 19, TypeScript, Vite 8, Tailwind CSS 4, React Router 7, Vitest, Playwright.
Apply only the parts that fit a local-only static tool: no Supabase, Dexie or TanStack Query.

## Overview

Rewrite all four views (`index`, weapon table, weapon detail, mod autobuild) and the shared
catalogue/engines as an SPA in the same folder. Keep the current Warframe visual identity
(light/dark theme, purple accent, English copy), preserve query-string state and keep numeric
parity with the vanilla engines during migration.

## Architecture decisions

- React Router routes: `/`, `/weapons`, `/detail`, `/build`; old `.html` URLs redirect to them
  while preserving `location.search`.
- Vite 8 + React 19 + TypeScript project in the repo root (same layout as Diamond_Scorer).
- Tailwind 4 with CSS tokens for the existing light/dark themes.
- Data converted from `data/*.js` to typed JSON modules under `src/data/`.
- Engines ported to TypeScript under `src/engines/`; parity tests and fixed-seed stochastic
  checks before deleting the vanilla files.
- Build optimizer separated from its old DOM code and ported to TypeScript; React renders the
  controls, results, status table, simulation chart, exhaustive search and library.
- Verified with `npm run typecheck`, `npm test`, `npm run build` and Playwright smoke tests.
- Remove the vanilla `.html`/`.js`/`.css` files only after the new app is verified.
- Old links (`build.html?weapon=...`, etc.) keep working through small redirect entry files.

## Task list

### Phase 1 — Foundation
- [x] Task 1: package/config scaffold (`package.json`, Vite, TS configs, Tailwind, Playwright,
  Vitest scripts).
- [x] Task 2: convert the data files to typed JSON modules and import them through one data layer.
- [x] Task 3: port the theme tokens and global Tailwind CSS; build the app shell and routing.

### Checkpoint: Foundation
- [x] `npm run typecheck` and `npm run build` pass.
- [x] Every route renders the shell.

### Phase 2 — Engine and catalogue parity
- [x] Task 4: port `enemy.js`, `sim.js` and `fight.js` to `src/engines/` TypeScript modules.
- [x] Task 5: add Vitest parity/regression tests for `calc`, `search`, enemy scaling, analytic
  engagement, status >100%, Incarnon evolutions and fixed-seed simulations.
- [x] Task 6: port the catalogue (`app.js`: weapon grouping, rankings, search, URL helpers) and
  shared formatting helpers.

### Checkpoint: Engines
- [x] `npm test` passes with parity fixtures.
- [x] Existing wagons produce the same key numbers as the vanilla engine.

### Phase 3 — Catalogue views
- [x] Task 7: implement Home (`index.html`) in React.
- [x] Task 8: implement Weapon table (`weapons.html`) with URL-synced filters, sorting, search
  and advanced columns.
- [x] Task 9: implement Weapon detail (`detail.html`) with search, attack modes, damage bars,
  rankings and general information.

### Checkpoint: Catalogue views
- [x] All three views work with the legacy query strings.
- [x] Playwright smoke covers navigation, filters, weapon detail and back/forward.

### Phase 4 — Build optimizer core and page
- [x] Task 10: extract the build optimizer/context/exhaustive logic from `build.js` to a typed
  module, including Riven, forced mods, Incarnon, arcanes and set summaries.
- [x] Task 11: implement Build page controls (weapon, goal, enemy, scenario, Riven, forced mods)
  with URL-synced state.
- [x] Task 12: implement results (recommended slots, stock vs built, status effects, fight
  simulation chart, exhaustive mode, library, set/Incarnon panels).

### Checkpoint: Build page
- [x] A Strun Wraith build with Vigilante mods and Incarnon evolutions renders and matches
  vanilla metrics.
- [x] Exhaustive search and simulation chart work.
- [x] No console errors.

### Phase 5 — Migration finish
- [x] Task 13: remove vanilla files, keep redirect entry files, update README/AGENTS/todo and
  add glossary/ADR documentation.
- [x] Task 14: run full verification (`npm run verify`) and final browser smoke.

## Risks and mitigations
| Risk | Impact | Mitigation |
|---|---|---|
| Engine port changes numbers | High | Parity fixtures and fixed-seed tests before UI work |
| Build page logic is large | High | Port pure logic first, React UI second, phase checkpoints |
| Data files are 2.5 MB | Medium | JSON imports + typed wrappers; lazy routes |
| Old shared links break | Medium | `.html` redirect entries preserving query strings |
| Vite dev-only execution | Medium | Document `npm run dev` / `npm run preview`; static build output |
