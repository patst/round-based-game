# ADR-0005: Testing and delivery — Vitest, Playwright, GitHub Actions releases

- **Status:** Proposed
- **Date:** 2026-12-03

## Context

AI agents make many of the changes in this project, so every change must be checked automatically, without a human playing the game.
The game must also be easy to start for the product owner without a dev setup (GDD §1.2: private hobby project for now, website/PWA as target).

## Options considered

1. **Vitest + Playwright, GitHub Actions, release zip** — Vitest shares Vite's config and runs the pure core in Node in milliseconds. Playwright drives a real Chromium with touch emulation, which covers the mobile requirement. A release zip with a tiny Node server runs anywhere.
2. **Jest + Cypress** — more setup with Vite and ESM; Cypress has weaker touch emulation.
3. **Only unit tests** — fast, but the input, camera and picking code (where most mobile bugs will be) stays untested.
4. **Deploy to GitHub Pages instead of releases** — needs a public repo or a paid plan for private repos; can be added later.

## Decision

- Unit tests with **Vitest** next to the code (`src/**/*.test.ts`).
- E2E tests with **Playwright** (`e2e/`), Chromium only, on a desktop and a phone (touch) profile, against the production build. Tests drive the game through real input; `window.__rbg` exposes read-only helpers.
- **GitHub Actions:** `ci.yml` (lint, format, typecheck, unit tests, build, e2e) on every push and PR; `release.yml` publishes a runnable zip as a GitHub release (`latest-main` pre-release for `main`, `vX.Y.Z` for tags).
- `@playwright/test` is pinned to an exact version so the browser build matches.

## Consequences

- `npm run check` is the single "is everything fine?" command for agents and humans.
- E2E tests depend on the debug API and `data-testid` attributes; HUD changes must keep them.
- WebKit/Firefox are not tested yet; Safari on iOS may need its own project later.
- Hosting on the web (Pages, itch.io) is a separate, later step (docs/development.md).
