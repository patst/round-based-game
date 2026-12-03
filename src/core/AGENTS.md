# src/core — rules core

Local rules for this folder (in addition to the root AGENTS.md). Spec: `docs/design/game-design.md`, `docs/design/combat.md`.

- **Pure and deterministic (ADR-0003).** No DOM, no three.js, no `Math.random`, no `Date.now`, no timers, no I/O. ESLint blocks most of these.
- **Randomness:** use `nextFloat` / `nextInt` from `rng.ts` with `state.rng`, and store the returned RNG state in the new GameState. Never keep RNG state outside GameState.
- **GameState is plain JSON data:** no classes, `Map`, `Set`, `Date` or functions inside it. When the shape changes, bump `version` in `types.ts` and add a migration in `serialization.ts`.
- **Immutability:** never mutate the input state. Build new objects (`{ ...unit, mp: … }`). Tests assert that the input is unchanged.
- **Commands** (`commands/`):
  - each command type has a handler in `commands/index.ts` that first validates, then returns `{ ok: true, state, events }`;
  - rule violations return `reject(reason, message)`; they never throw. Add new reasons to `RejectReason`;
  - every command carries `side`; check that the unit belongs to that side;
  - emit a `GameEvent` for everything the view must animate or show.
- **Numbers** come from `balance.ts`, each with a GDD reference. No magic numbers in rule code.
- **Public API:** export new modules through `index.ts`; other layers import only from `core` (the index).
- **Tests** live next to the code (`*.test.ts`) and use the builders in `tests/helpers.ts`.
