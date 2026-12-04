# Milestone 0 — Tech spike

**Goal (GDD §8):** an isometric grid that renders on a phone, with tap-to-move and a path preview. It checks the engine choice (ADR-0002) and the architecture (ADR-0003).

**Status:** done (2026-12-03).

## What exists

| Area        | Content                                                                                                                                                                                         | Files                             |
| ----------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------- |
| Rules core  | Game state, seeded RNG, 8-direction grid, Dijkstra pathfinding with MP costs, MP/AP budgets, commands `move`, `face`, `setStance`, `endTurn`, generated skirmish map, save/load                 | `src/core/`                       |
| AI          | Enemies walk towards the nearest soldier and look at it (no attacks)                                                                                                                            | `src/ai/simpleAi.ts`              |
| Rendering   | three.js orthographic iso camera, 90° rotation, zoom, pan; instanced tiles and walls; placeholder units with facing arc and selection ring; highlight overlay; move animation; render on demand | `src/render/`                     |
| Input       | Tap/click, drag pan, pinch/wheel zoom, mouse hover preview, keys Q/E/Enter/Esc                                                                                                                  | `src/app/input.ts`, `src/main.ts` |
| HUD         | Round label, unit panel with HP bar and MP/AP pips, Look/Duck/End turn, rotate, New game, preview text, toasts                                                                                  | `src/ui/`                         |
| Persistence | Autosave at the start of each player turn (localStorage)                                                                                                                                        | `src/app/persistence.ts`          |
| Tests       | 74 unit tests, 10 e2e flows × 2 device profiles                                                                                                                                                 | `src/**/*.test.ts`, `e2e/`        |
| Delivery    | CI workflow, release workflow with a runnable zip                                                                                                                                               | `.github/workflows/`              |

## Rules implemented (and where they come from)

- MP = 3 + agility/20, −1 per 25 % HP lost, load penalty, minimum 1 (GDD §4.3.1).
- AP = 4 for everyone; leftover AP are discarded; up to 2 MP carry over (GDD §4.3.2).
- Orthogonal step 1 MP, diagonal 1.5 MP, rough terrain ×2, ducked ×2, path total rounded up; no corner cutting; units block tiles (GDD §4.4).
- Facing: units face their last step; choosing a look direction is free right after a move, otherwise 1 MP (GDD §6, Q21).
- Stance change 1 MP (GDD §4.4).
- Tap → preview → tap again to confirm (GDD §6).

## Decisions made during M0 (not in the GDD before)

These are implementation choices, marked **[Proposed]** until reviewed:

- **Two player soldiers** (Mira, Bren) in the test skirmish, to test switching between soldiers. The campaign still starts with one soldier (GDD §5.1).
- **Units block movement** for both sides (no walking through allies).
- **No corner cutting** around walls on diagonal steps.
- **Carry limit** = strength × 0.5 (items arrive later).
- **HP** = 15 + health × 0.5 (40 HP at health 50, combat.md C6).
- **Desktop also needs two clicks** to move (hover only previews), exactly as GDD §6 describes.
- **The camera starts centred on the first soldier.**

## Known limitations

- No combat, no line of sight / fog of war, no items, no win/lose conditions in the skirmish.
- Placeholder geometry instead of CC0 low-poly models (GDD §7).
- Walls are not see-through yet (GDD §6 occlusion); rotating the camera is the workaround.
- No PWA/offline yet.
- The three.js bundle is ~144 kB gzip (whole library imported); fine for now.
- `viewFor(state, player)` (fog-of-war view, ADR-0003) is not needed until LOS exists.

## Suggested next steps (Milestone 1 — vertical slice)

1. Line of sight and fog of war (GDD §4.7) as pure functions in `core/rules/`, then `viewFor`.
2. Ranged and melee attacks with the combat factors from `docs/design/combat.md` (hit roll with the seeded RNG, body parts, armor, criticals, bleeding).
3. Win/lose for a sector (GDD §4.8).
4. AI that attacks and uses cover (utility AI, GDD §4.9).
5. Attack preview with labels and gauge (combat.md C9).
6. Replace placeholder meshes with a CC0 low-poly asset pack (glTF).
