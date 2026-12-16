# Architecture Overview

Status: implemented in Milestones 0 and 1. Based on ADR-0002 (three.js, accepted) and ADR-0003 (deterministic command-based core).

## Layers

```
┌──────────────────────────────────────────────────────────┐
│ ui/        HTML overlay: HUD, buttons, pips, toasts      │  ← displays data, forwards button presses
├──────────────────────────────────────────────────────────┤
│ render/    three.js scene, iso camera, picking, animation│  ← reads state, animates events
├──────────────────────────────────────────────────────────┤
│ app/       controller, input, autosave, debug API        │  ← input → Command; owns the current state
├──────────────────────────────────────────────────────────┤
│ ai/        enemy AI: state → Command[]                   │  ← same commands as the player
├──────────────────────────────────────────────────────────┤
│ core/      PURE rules: GameState, Commands, Events, RNG, │  ← no imports from the layers above
│            pathfinding, LOS/fog, combat, scenarios, save │
└──────────────────────────────────────────────────────────┘
```

Dependencies point **downward only**. ESLint enforces this for `core/` and `ai/` (`eslint.config.js`): no three.js, no DOM globals, no `Math.random`, no `Date.now`.

## Core flow

```
tap ─▶ app/controller ─Command─▶ core.applyCommand(state, cmd)
                                      │
                    rejected(reason, message) ──▶ ui toast
                                      │
                         ok: { state', events[] }
                                      │
      controller.state = state' ─┴─▶ view = viewFor(state', 'player')
                                      ─▶ render.playEvents(events, view) ─▶ ui.render(view)
```

The view and the HUD only ever see `viewFor(state, 'player')`: enemies the player can't see are not in it (GDD §4.7). `applyCommand` updates both sides' last known enemy positions (`state.intel`) and the battle status after every command.

The enemy turn runs the same way: `ai.planTurn(state)` returns commands, and the controller applies and animates them one by one. The AI plans with the full state but only _uses_ what its side sees or remembers (`visibleEnemyIds`, `state.intel`), so it is fair.

## Source map

```
src/
  main.ts               # boot: wires view, HUD, controller, input, keyboard
  core/                 # rules (spec: docs/design/game-design.md, combat.md)
    AGENTS.md           # local rules for agents
    index.ts            # public API of the core — import from here
    types.ts            # GameState, Unit, Tile, Coord, Facing …
    balance.ts          # all tunable numbers, with GDD references
    rng.ts              # seeded PRNG; state stored in GameState.rng
    grid.ts             # directions, coord helpers, facingToward, unitAt
    commands/           # Command & GameEvent types, applyCommand dispatcher + handlers
    rules/budget.ts     # MP/AP formulas, wound/load penalties, turn refresh
    rules/pathfinding.ts# Dijkstra in half-MP units, planMove
    rules/visibility.ts # line of sight, sight range, visibleTiles, intel, viewFor
    rules/combat.ts     # cover, hit/crit chance, damage, previewAttack, labels, bandage cost
    rules/threat.ts     # threat preview: who can hit a tile, own targets from a tile (GDD §6)
    scenario.ts         # scenarios: generated skirmish, fixed duel, registry (SCENARIOS)
    serialization.ts    # save/load with version check
  ai/simpleAi.ts        # fair utility AI with roles (brute/archer), retreat and flee; guard, cover, attack, reload, bandage
  app/
    controller.ts       # tap flow, selection, move/attack preview, dispatch, enemy turn, autosave
    input.ts            # pointer/touch: tap, drag-pan, pinch/wheel zoom, hover
    persistence.ts      # localStorage autosave
    debugApi.ts         # window.__rbg (read-only) for e2e tests
  render/
    gameView.ts         # scene, terrain, fog, units, health bars, highlights, animations, picking (tiles and unit figures), see-through obstacles
    threatLayer.ts      # threat preview lines and chance badges (GDD §6)
    isoCamera.ts        # orthographic iso camera with 90° rotation and zoom
    palette.ts          # placeholder colours
  ui/hud.ts, styles.css # HUD overlay: squad bar, unit panel, attack panel, end overlay (data-testid on every control)
tests/helpers.ts        # unit-test builders: makeMap, makeUnit, makeState
e2e/                    # Playwright specs + helpers
scripts/serve.mjs       # zero-dependency static server (release zip, serve:dist)
release-files/          # start scripts + README copied into the release zip
```

## Key conventions

- **Coordinates:** tile `(x, y)` ↔ world `(x, 0, y)`; tile size 1; ground at y = 0. Facing index 0–7 clockwise from north (−y), see `grid.ts`.
- **Costs in half MP:** pathfinding uses integers (orthogonal = 2, diagonal = 3 per grass tile) so 1.5 stays exact; the path total is rounded up once.
- **State updates are immutable:** handlers return new objects; tests check that the input is untouched.
- **Commands carry the issuing `side`**, so a future server can reject commands for units the client doesn't own.
- **Rendering on demand:** `GameView.requestRender()` draws one frame; animations keep requesting frames until they finish.
- **Picking** intersects the ground plane (y = 0), not meshes. When height levels arrive (GDD Q13) this needs a per-tile height lookup.

## Adding things

| To add …          | Do this                                                                                                             |
| ----------------- | ------------------------------------------------------------------------------------------------------------------- |
| A rule or command | Skill `implement-game-rule`: spec in GDD → tests → handler in `core/commands/` → event → animate in `render/` → HUD |
| A tunable number  | `core/balance.ts` with a GDD reference                                                                              |
| A HUD control     | `ui/hud.ts` with a `data-testid`, action in `HudActions`, wiring in `main.ts`, e2e test                             |
| A new state field | `core/types.ts`; bump `version` and add a migration in `serialization.ts` if old saves must load                    |

## Multiplayer path (later)

1. **Hotseat:** two human sides on one device. The controller would run `planTurn` only for AI sides.
2. **Async online:** a server stores state + command log and validates each command with the same `core/`.
3. Each client receives `viewFor(state, side)` (built in M1) so it never learns what fog of war hides. Still to hide for online play: the RNG state (it would let a client predict rolls).
