# Development, Testing & Deployment

## Requirements

- **Node.js 20+** (CI uses 22) and npm.
- For e2e tests: Playwright's Chromium (`npx playwright install chromium`).

## Start the game (from source)

```bash
npm install
npm run dev
```

Vite prints a local URL (default http://localhost:5173/) and a network URL. Open the network URL on a phone in the same Wi-Fi to test touch controls.

URL options:

| Option           | Effect                                                                                             |
| ---------------- | -------------------------------------------------------------------------------------------------- |
| `?seed=123`      | Start a new game with a fixed map (ignores the autosave)                                           |
| `?scenario=duel` | Start a scenario: `skirmish` (default) or `duel` (1 vs 1, for quick checks); combine with `?seed=` |
| `?fresh`         | Delete the autosave and start a new game                                                           |

## Start the game (from a release, no source needed)

1. Open the repository's **Releases** page on GitHub.
2. Download `round-based-game-<version>.zip` from the latest release (`latest-main` is the newest build of `main`; `vX.Y.Z` are tagged versions).
3. Unpack it and run `./start.sh` (Linux/macOS) or `start.bat` (Windows). Node.js 20+ is required.
   Without Node.js: `cd game && python3 -m http.server 8080`, then open http://localhost:8080/.

Opening `game/index.html` directly does **not** work: browsers block JavaScript modules on `file://`.

## Commands

| Command                 | What it does                                                     |
| ----------------------- | ---------------------------------------------------------------- |
| `npm run dev`           | Dev server with hot reload                                       |
| `npm run build`         | Typecheck + production build into `dist/`                        |
| `npm run preview`       | Serve `dist/` on http://localhost:4173                           |
| `npm run serve:dist`    | Serve `dist/` with the zero-dependency server used in releases   |
| `npm test`              | Unit tests (Vitest), `src/**/*.test.ts`                          |
| `npm run test:coverage` | Unit tests with coverage for `core/` and `ai/`                   |
| `npm run e2e`           | E2E tests (Playwright), builds and serves the game automatically |
| `npm run lint`          | ESLint, including the layer rules from ADR-0003                  |
| `npm run typecheck`     | TypeScript without emitting                                      |
| `npm run format`        | Prettier (write); `format:check` only checks                     |
| `npm run check`         | Everything CI runs: lint, typecheck, unit tests, build, e2e      |

### E2E tests in a sandbox with a preinstalled Chromium

`@playwright/test` is pinned to a fixed version. If Playwright can't find its browser, either run `npx playwright install chromium`, or point it to an existing Chromium:

```bash
PW_CHROMIUM_PATH=/path/to/chromium npm run e2e
```

## Continuous integration

`.github/workflows/ci.yml` runs on every push and pull request:

1. **check:** lint, format check, typecheck, unit tests with coverage, build (uploads `dist` as an artifact).
2. **e2e:** Playwright on a desktop and a phone (touch) profile. On failure, the report and screenshots are uploaded as an artifact.

## Releases

`.github/workflows/release.yml` builds the game and publishes a zip (game + `serve.mjs` + start scripts + README):

| Trigger                              | Result                                             |
| ------------------------------------ | -------------------------------------------------- |
| Push to `main`                       | Pre-release **`latest-main`** (replaced each push) |
| Push a tag `v*` (e.g. `v0.1.0`)      | Release **`v0.1.0`**                               |
| Manual run (Actions → Release → Run) | Pre-release `latest-main` from the chosen branch   |

To publish a version:

```bash
npm version 0.2.0 --no-git-tag-version
git commit -am "Release 0.2.0"
git tag v0.2.0
git push origin main --tags
```

The version shown in the game comes from `APP_VERSION` (set by the workflow) or `package.json` + git commit (`window.__rbg.version`).

## Deployment (hosting the game on the web)

The game runs on **GitHub Pages** for free (ADR-0006). The build in `dist/` is a static site with relative paths, so it works from any sub-path.

| What           | URL                                                            | Workflow                           |
| -------------- | -------------------------------------------------------------- | ---------------------------------- |
| Latest `main`  | https://patst.github.io/round-based-game/                      | `.github/workflows/pages.yml`      |
| A pull request | https://patst.github.io/round-based-game/pr-preview/pr-NUMBER/ | `.github/workflows/pr-preview.yml` |

- Both workflows push to the generated **`gh-pages`** branch. Never edit it by hand. `main` goes to the branch root; PR previews go to `pr-preview/pr-<number>/`, and the deploy of `main` keeps that folder.
- A PR preview is deployed when the PR is opened and on every push to it. A bot comment on the PR links to it. It is removed when the PR is closed or merged.
- Pull requests from forks get no preview (their token can't push here).
- Each PR preview keeps its own autosave, so playing a preview doesn't touch the save of the main game.
- Pages may take a minute or two after the workflow finishes before the new build shows up.
- The repository must stay public to use Pages for free.

**One-time repository setup:** Settings → Pages → Build and deployment → Source **Deploy from a branch**, branch **`gh-pages`**, folder **`/ (root)`**. The branch exists after the first run of either workflow (run "Deploy to GitHub Pages" by hand from the Actions tab if needed).

Other static hosts (Netlify, Cloudflare Pages, itch.io as an HTML5 game) also work: upload the contents of `dist/`.

**PWA / offline** (GDD §1.2) is not built yet; it comes with a later milestone (manifest + service worker).

## Troubleshooting

| Problem                                 | Fix                                                                           |
| --------------------------------------- | ----------------------------------------------------------------------------- |
| Black screen, console says WebGL failed | Enable hardware acceleration; very old phones may lack WebGL                  |
| The game continues an old game          | It autosaves each player turn; press **New** or open `?fresh`                 |
| An old save is gone after an update     | Saves from an older save format version are discarded (M1 changed the format) |
| E2E: "Executable doesn't exist"         | `npx playwright install chromium` or set `PW_CHROMIUM_PATH`                   |
| E2E: port 4173 in use                   | Stop the other preview server or run with `E2E_PORT=4180`                     |
