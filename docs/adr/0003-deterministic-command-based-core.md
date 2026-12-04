# ADR-0003: Deterministic, command-based rules core, separate from rendering

- **Status:** Proposed
- **Date:** 2026-12-03

## Context
Multiplayer is out of scope now, but it must stay possible (GDD §1.3).
Turn-based games suit a strict model/view split. Automated tests and AI agents work best with pure functions that need no browser.

## Decision
- `src/core/` contains all game rules as **pure TypeScript** with no dependencies on the engine, the DOM or the network.
- `GameState` is plain serializable data (JSON).
- Every change goes through `applyCommand(state, command) → { state, events }`. Commands are validated first, and invalid commands are rejected with a reason.
- Randomness comes **only** from a seeded PRNG whose state lives in `GameState`.
- The player's UI and the AI both create the same `Command` types.
- The rendering layer subscribes to `GameEvent`s and animates them. It never changes state.
- A visibility function `viewFor(state, playerId)` returns the fog-of-war view of the state. The UI renders only that view.

## Consequences
- Saving and loading is serialisation. Replays and bug reports are seed + command log.
- Hotseat multiplayer is almost free. Online multiplayer means running the same core on a server (authoritative) and sending each client `viewFor`.
- Rules can be unit-tested without rendering, and an agent can test them headless.
- Cost: animation code must be driven by events, which is more work than changing sprites directly.
