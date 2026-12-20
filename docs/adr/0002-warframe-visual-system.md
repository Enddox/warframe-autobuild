# ADR 0002 — Single Warframe visual system inspired by warframe.com

- Status: accepted
- Date: 2026-12-20

## Context

The React rewrite inherited the old light/dark theme with a purple accent. The owner wants the
whole UI to look like the official `https://www.warframe.com/en` site: same header, typography,
palette, buttons, cards, sections and footer, with a single Warframe theme and no theme toggle.

## Decision

- Remove the theme switcher, the `data-theme` attribute/bootstrap script and `src/lib/theme.ts`.
  `color-scheme: dark` is fixed in CSS.
- Define the Warframe tokens and component styles in `src/index.css`: `#121214` page base,
  black panels, `#18181c` footer, `#ff5151` red accent, `#ddc57d` Prime gold, `#65c4ed` cyan.
  Roboto for body/buttons and Imbue for uppercase section titles (Google Fonts).
- Reuse the official site's visual patterns, not its content: dark fixed header with logo, nav
  and grunge white/outline buttons; home masthead with background art, logo lockup and tagline;
  centered display section titles; red-titled cards with grunge buttons; guide cards; centered
  footer with logo, nav and badges.
- Keep a small set of visual assets locally in `public/images/` (official logo, hero art,
  grunge textures, lotus pattern) so the app still works offline and does not hotlink the site.
  A fan-project attribution note stays in the footer.
- Catalogue, detail and build views keep their DOM semantics, selectors, logic and data; they
  only receive the new skin through the shared classes.

## Consequences

- One theme only: no light palette, no toggle, no persisted preference.
- The UI depends on Google Fonts for exact typography; fallback fonts keep it usable offline.
- Visual regressions are checked with Playwright screenshots; axe must stay free of serious
  violations (footer inline links are cyan, underlined and bold).
