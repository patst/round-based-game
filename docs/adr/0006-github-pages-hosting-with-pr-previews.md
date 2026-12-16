# ADR-0006: Web hosting on GitHub Pages with pull request previews

- **Status:** Accepted
- **Date:** 2026-12-16

## Context

The product owner wants to playtest the game on a phone and a PC without a dev setup and without any hosting costs.
Features in pull requests should be playable before they are merged.
ADR-0005 left web hosting for later. The repository is public, so GitHub Pages is free.
The build in `dist/` is a static site with a relative base (`./`), so it runs from any sub-path.

## Options considered

1. **GitHub Pages, source "GitHub Actions"** (`actions/deploy-pages`) — the official way, no extra branch. But each deployment replaces the whole site, so a PR preview would replace the main game. One site per repository means no PR previews.
2. **GitHub Pages, source "Deploy from a branch" (`gh-pages`)** — `main` is copied to the branch root, each PR to `pr-preview/pr-<number>/` (`rossjrw/pr-preview-action`), and the preview folder is removed when the PR closes. Free, and everything stays on GitHub. Cons: a generated branch with build output; previews from forks don't work (their token can't push); all previews share one origin, so they share `localStorage`.
3. **Cloudflare Pages / Netlify** — free tiers with built-in PR previews on separate origins. Cons: another account and a third-party app with access to the repository.

## Decision

We host the game on **GitHub Pages from the `gh-pages` branch** (option 2):

- `.github/workflows/pages.yml`: every push to `main` builds and deploys to the branch root and keeps `pr-preview/`.
- `.github/workflows/pr-preview.yml`: every pull request from a branch of this repository is deployed to `pr-preview/pr-<number>/`. A comment on the PR links to it, and the preview is removed when the PR is closed.
- The autosave key includes the PR number on preview paths, so a preview never reads, overwrites or deletes the save of the main game.

## Consequences

- The game is at `https://patst.github.io/round-based-game/`, PR previews at `…/pr-preview/pr-<number>/`.
- The repository must stay public (or move to a paid plan) to keep Pages free.
- The `gh-pages` branch is generated: never edit it by hand.
- Pull requests from forks get no preview.
- If the repository becomes private or previews need separate origins, move to option 3 with a new ADR.
