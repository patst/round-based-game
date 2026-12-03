# Coding Guidelines

These apply once code exists. The stack follows ADR-0002 (proposed: TypeScript, Vite, three.js, Vitest).

## Language & tooling
- TypeScript `strict: true`, and also `noUncheckedIndexedAccess`. No `any`; use `unknown` and narrow it.
- ES modules only. Formatting via Prettier. Linting via ESLint, with an import-boundary rule that stops `core/` from importing the other layers.
- Prefer named exports. Use one main concept per file.

## Rules core (`src/core/`)
- **Pure and deterministic.** Do not use `Math.random`, `Date.now`, the DOM, `window` or timers. Randomness comes from `rng` in the state.
- **State is plain data.** Use no classes with behaviour in `GameState`, and no `Map`/`Set` (use records and arrays), so that the state serializes to JSON.
- **Immutability:** commands return a new state. Mutating a draft through a helper such as Immer is allowed, if the change is kept local.
- **Commands** use discriminated unions (`type: 'move' | 'shoot' | …`). Each command has `validate` and `apply`. `validate` returns a reason when it rejects a command and never throws for expected rule violations.
- **Reference the spec:** formulas carry a comment like `// GDD §4.3`.
- Numbers that balancing will tune (AP costs, ranges, damage) go in a data/config file, not inline.

## Testing
- Every rule in `core/` has unit tests (Vitest). Use a fixed seed so tests are deterministic.
- When a bug is fixed, add a regression test first.
- When state is complex, prefer small scenario builders (`makeSoldier({ agility: 50 })`) over large fixtures.

## Rendering & UI
- The render layer never changes `GameState`. It reacts to `GameEvent`s.
- Every interaction works with touch: no logic depends on hover or right-click. Touch targets are at least 44×44 CSS px.
- Mobile performance: render on demand when nothing animates, which is fine for a turn-based game, and keep draw calls low (instancing for tiles).

## Commits
- Small, focused commits in imperative mood (`Add line-of-sight check`).
- Code and the docs it affects (GDD, ADR, AGENTS.md) change in the same commit.
