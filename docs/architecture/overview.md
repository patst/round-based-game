# Architecture Overview

Status: planned (no code yet). Based on ADR-0002 (proposed) and ADR-0003 (proposed).

## Layers

```
┌──────────────────────────────────────────────────────────┐
│ ui/        HTML overlay: action bar, soldier panel, menus│
├──────────────────────────────────────────────────────────┤
│ render/    three.js scene, iso camera, picking, animation│  ← reads view state, plays events
├──────────────────────────────────────────────────────────┤
│ app/       game loop, input → Command, save/load, routing│
├──────────────────────────────────────────────────────────┤
│ ai/        enemy AI: state view → Command[]              │  ← uses the same commands as the player
├──────────────────────────────────────────────────────────┤
│ core/      PURE rules: GameState, Commands, Events, RNG, │  ← no imports from the layers above
│            pathfinding, LOS, combat, strategic map       │
└──────────────────────────────────────────────────────────┘
```

Dependencies point **downward only**. `core/` is plain TypeScript and runs in Node (for tests, and later on a server) and in the browser.

## Core flow

```
input / AI  ──Command──▶  validate(state, cmd)  ──ok──▶  apply(state, cmd)  ──▶  { newState, events[] }
                               └─ rejected(reason)                                 │
                                                                    render/ui animate events
```

## Planned folder layout

```
src/
  core/        # rules (GDD is the spec)
    state/     # GameState types, serialization
    commands/  # one file per command: validate + apply
    rules/     # combat, AP, LOS, pathfinding
    rng.ts     # seeded PRNG (state stored in GameState)
  ai/
  app/
  render/
  ui/
tests/         # or co-located *.test.ts
```

## Multiplayer path (later)
1. **Hotseat:** two human players on one device. This works as soon as `GameState` has more than one player side.
2. **Async online:** the server stores the state and the command log, and validates each command with the same `core/`.
3. Each client receives `viewFor(state, playerId)` so the client never learns what fog of war hides.
