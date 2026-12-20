# ADR 0001 — Rewrite the static Warframe tool as a Vite React SPA

- Status: accepted
- Date: 2026-12-20

## Context

The project is a four-page vanilla HTML/CSS/JS static tool. Its catalogue calculation and
build optimizer are mature and already verified against the WARFRAME Wiki. The team wants the
same stack used by Diamond_Scorer (React 19, TypeScript, Vite 8, Tailwind 4, React Router 7,
Vitest, Playwright) while keeping the project local-only.

## Decision

- Move all UI into a React 19 + TypeScript SPA built with Vite and styled with Tailwind 4.
- Keep the existing light/dark Warframe visual identity and the existing English UI copy.
- Routes are `/`, `/weapons`, `/detail` and `/build`; filter/build parameters stay in the query
  string. Small legacy entry files redirect old `.html` URLs.
- Convert the dataset from global `data/*.js` files into typed modules/JSON under `src/data/`.
- Port the combat engines to TypeScript modules and add Vitest parity tests before removing the
  vanilla implementation.
- Do not add Supabase, Dexie or TanStack Query: there is no backend, account or remote sync.

## Consequences

- The app runs through Vite (`npm run dev`) or a static server (`npm run preview`), not by
  double-clicking an HTML file.
- Deep links work on the dev/preview server; a static host should apply SPA fallback rules.
- Future data updates happen in the typed data layer rather than the old global scripts.
