# Testing Guidelines

Two layers of automated tests. Both run in CI on every push (`docs/development.md`).

| Layer | Tool       | Location                              | Tests what                                                     |
| ----- | ---------- | ------------------------------------- | -------------------------------------------------------------- |
| Unit  | Vitest     | `src/**/*.test.ts` (next to the code) | Rules core and AI: pure functions, no browser                  |
| E2E   | Playwright | `e2e/*.spec.ts`                       | The built game in Chromium, desktop and phone (touch) profiles |

## Unit tests (`src/core`, `src/ai`)

- **Every rule has tests.** A new command or rule in `core/` comes with tests for the normal case, the edge cases (0 MP, blocked tiles, map edge) and every rejection reason.
- **Use the builders** in `tests/helpers.ts`: `makeMap([...rows])` (`.` grass, `,` rough, `c` cover, `#` wall), `makeUnit({...})`, `makeState(map, units)`. Prefer a tiny hand-drawn map over a generated one.
- **Determinism:** fixed seeds only. A test that uses `createSkirmish` passes a literal seed.
- **Purity checks:** for new commands, assert the input state is unchanged (see `commands.test.ts`).
- **Reference the design:** test names or comments cite the GDD section (`GDD §4.3.2`).
- **Regression first:** when fixing a bug, first add a test that fails.

## E2E tests (`e2e/`)

- **Drive the game like a player:** real clicks and touch taps on the canvas (`tapTile`), real button clicks via `getByTestId`.
- **`window.__rbg` is read-only** (`src/app/debugApi.ts`): use it to find where a tile is on screen (`tileToScreen`), to read state, and to wait until animations finish (`waitIdle`). Never add debug functions that change state; that would skip the code the test should cover.
- **Stable selectors:** HUD elements have `data-testid` attributes. Add one when you add a control.
- **Fixed seed:** `startGame(page, seed, scenario)` clears the autosave and loads `?scenario=…&seed=…`. Use the `duel` scenario for combat flows (the enemy is visible from the start).
- **Random outcomes:** to get a specific outcome (a hit, a bleeding soldier), search for a seed with the real rules in node (`applyCommands` + `planTurn`) inside the test, as `e2e/combat.spec.ts` does. Never add a debug switch for it.
- **Stale server:** Playwright reuses a server already running on the e2e port. Stop your own `vite preview` before `npm run e2e`, or you test an old build.
- **Screen-safe targets:** pick tiles with `pickVisibleReachableTile`, which avoids the HUD panels and works after camera changes and on the phone viewport.
- **Both projects:** every test runs on `desktop` and `mobile` (Pixel 7, touch). If a feature differs by input, branch on `testInfo.project.use.hasTouch`.
- Keep e2e tests few and meaningful (one per user-visible flow). Rule details belong in unit tests.

## What a change needs

| Change                                 | Unit test                | E2E test                                             |
| -------------------------------------- | ------------------------ | ---------------------------------------------------- |
| New/changed rule or command in `core/` | ✔                        | only if a new UI flow appears                        |
| AI behaviour                           | ✔                        | –                                                    |
| New HUD control or input gesture       | –                        | ✔                                                    |
| Rendering only (colours, meshes)       | –                        | screenshot check by hand (skill `verify-in-browser`) |
| Save format change                     | ✔ round-trip + migration | ✔ autosave test still passes                         |
