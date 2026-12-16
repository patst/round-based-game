# Milestone 1 — Vertical slice

**Goal (GDD §8):** one complete tactical battle. 1 to 2 soldiers against 3 to 4 enemies: move, shoot, cover, line of sight, a basic AI, win and lose.

**Status:** built (2026-12-04). Every number below is **[Proposed]** until the product owner reviews it in a playtest.

## What exists

| Area        | Content                                                                                                                                           | Files                                   |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------- |
| Rules core  | Line of sight, sight range, cover, `viewFor`, last-known enemy positions, attacks, reload, bandage, bleeding, downed, auto-duck, win/lose         | `src/core/rules/`, `src/core/commands/` |
| Scenarios   | `skirmish` (generated 22×22 map with cover crates (Q30), 2 soldiers vs 3 bandits) and `duel` (small fixed map, for tests and quick manual checks) | `src/core/scenario.ts`                  |
| AI          | Fair utility AI: only uses what its side sees or saw; moves to tiles with a shot and cover, attacks, reloads, bandages, guards until it spots you | `src/ai/`                               |
| Rendering   | Cover crates, fog (tiles out of sight darkened, unseen enemies hidden), health bars with bleeding marker, projectiles, downed units lie down      | `src/render/`                           |
| HUD         | Squad bar (portraits with HP and bleeding), attack panel (snap/aimed, body part, label + gauge, numbers toggle), Bandage, Reload, end overlay     | `src/ui/`                               |
| Save format | GameState version 2. Version 1 saves (M0) are discarded with a warning; there is no migration because M0 had no campaign progress to keep         | `src/core/serialization.ts`             |
| Tests       | 134 unit tests (coverage ~96 % of `core/` and `ai/`), 15 e2e flows × 2 device profiles (desktop, Pixel 7)                                         | `src/**/*.test.ts`, `e2e/`              |

## Rules implemented

References are to `docs/design/game-design.md` (GDD) and `docs/design/combat.md`. All numbers live in `src/core/balance.ts`.

### Line of sight and fog (GDD §4.7)

- **Sight range** = 6 + perception / 10 tiles (11 at perception 50), measured in Chebyshev distance (the same distance the grid uses for movement). Soldiers see all around; facing does not limit sight yet.
- **Line of sight** runs from tile centre to tile centre. Walls block it. Cover crates and units don't. If the line passes exactly through a corner, it is blocked only if both tiles beside the corner are walls.
- **Fog:** the player sees enemy units only while one of their soldiers sees them. Terrain is always visible (the sector map is known from the strategic layer); tiles that no soldier sees are drawn darker.
- **Last known positions:** each side remembers where it last saw each enemy. The AI uses this memory instead of the true positions (fairness, ADR-0003 `viewFor`).
- **Known limitation (fixed after M1):** a hidden enemy blocked its tile, and a move through it was rejected, which revealed that something was there. Since 2026-12-16 moves stop when an enemy comes into view (see below).

### Cover (GDD §4.1, combat.md C1)

- Tile kinds: `cover` (crates, low walls) is **half cover**: not walkable, does not block sight. `wall` is **full cover** and blocks sight.
- A target is in cover when a cover or wall tile is orthogonally next to it on the side that faces the attacker: the attacker is at least as far along that direction as sideways (a 90° cone per side). The best cover counts.
- Melee attacks ignore cover.

### Attacks (GDD §4.4, combat.md C1–C8)

- **Cost:** snap attack 2 AP, aimed attack 3 AP (also for melee). Only aimed attacks choose a body part; snap attacks hit a random part (torso 70 %, legs 20 %, head 10 %).
- **Range:** melee weapons reach adjacent tiles (diagonals too). Ranged weapons have an effective range and a maximum range.
- **Hit chance, ranged** = 30 + marksmanship / 2 + weapon accuracy + 30 if aimed (Q22) − 10 per tile beyond effective range (Q29) − cover (half 20, full 40) − 10 if the target is ducked − target agility / 10 − 5 per wound step of the attacker (each 25 % HP lost) − body part (head 25, legs 10), clamped to 5–95 %.
- **Hit chance, melee** = 40 + strength / 4 + agility / 4 + weapon accuracy + 30 if aimed − target agility / 10 − attacker wound penalty − body part, clamped to 5–95 %. No range, cover or stance modifiers.
- **Critical chance** = 5 + marksmanship / 20 (melee: strength / 20) + 10 on a head hit + 10 from the flank / + 20 from behind. Flank and behind come from the target's facing: the direction to the attacker is 2 steps (of 8) away from the facing → flank, 3–4 steps → behind.
- **Damage** = weapon roll (+ (strength − 50) / 10 for melee weapons, never below 0) × body part (head 1.5, torso 1, legs 0.75) × 1.5 on a critical, then reduced by armor % minus armor piercing (never below 0 %), rounded, at least 1.
- **Weapons:** short bow 8–12, accuracy +5, effective range 6, max 12. Crossbow 12–18, armor piercing 20, accuracy +10, effective range 8, max 14, must be reloaded (2 AP) after each shot. Sword 10–14, accuracy +5. Mace 9–13, armor piercing 25.
- **Armor:** leather jerkin 15 % on the torso for everyone in the slice; no helmets or greaves yet.
- **Wounds:** every hit causes 1 bleeding wound, a critical hit 2. At most 3 bleeding wounds count. A leg hit also gives a **leg wound**: −1 MP at once and −1 MP per leg wound from the next turn on (until the end of the battle).
- **Auto-duck (C8):** a standing target with at least 1 MP left ducks before the hit roll, once per enemy turn. It costs 1 MP. The attack preview already accounts for it. At the start of its next turn the unit may stand up for free (Q23); the Stand button then says **Stand (free)**, and the AI always uses it. The per-soldier switch to turn auto-duck off comes later.
- **No grazes (C7):** an attack hits or misses.

### Bleeding, bandages, downed (GDD §4.6, §5.3, §5.5)

- At the start of its side's turn, a bleeding unit loses 1 HP per bleeding wound. Bleeding can down a unit.
- **Bandage:** stops all bleeding of one unit (self or an adjacent ally). 2 AP, or 1 AP with Medicine ≥ 50; +1 AP when a unit bandages itself. Each soldier carries 2 bandages, enemies 1. Bandages restore no HP. Medic kits come later.
- **Downed** at 0 HP: the unit lies on its tile, still blocks it, can't act and can't be attacked again. Its bleeding stops (it needs a medic after the battle, §5.3).

### Win and lose (GDD §4.8)

- **Won** when every enemy is downed. **Lost** when every soldier is downed. The game emits `battleEnded`, rejects further commands and shows a Victory/Defeat overlay with a New game button.
- Fleeing and retreating from a map edge come later. _(Enemies retreat and flee since 2026-12-16, see below; the player's retreat still comes later.)_

### AI (GDD §4.9)

A simple, fair utility AI in `src/ai/`. Per unit, in unit order:

1. It knows only the enemies its side sees now or saw before (last known position).
2. It bandages itself if it bleeds and is below half HP or has 2+ wounds.
3. It reloads an unloaded crossbow.
4. If it knows no enemy, it holds its position (guard).
5. Otherwise it scores the tiles it can reach: expected damage of the best attack from there (only on enemies it sees from there), plus the cover the tile gives against known enemies, minus a little for MP spent. Melee units score tiles next to a target, and prefer flank and rear tiles. If no tile allows an attack, it moves towards the closest known enemy by walking distance (walls count).
6. It attacks the target with the best expected damage: aimed (torso) when it has 3 AP, otherwise snap. It faces the closest known enemy at the end.

## Decisions made during M1 (not in the GDD before)

All **[Proposed]**:

- Terrain is always visible; only units are hidden by fog.
- Sight range and Chebyshev distances as above; all-round vision.
- Melee attacks can also be aimed (3 AP, choose a body part).
- Every hit bleeds (GDD §4.6); a critical adds a second bleeding wound instead of "causes bleeding".
- Attacking turns the attacker to face the target (free).
- Opening the attack panel moves the camera so that the target stays visible above the panel.
- Bren carries a crossbow (the M0 skirmish had no weapons); the bandits are weaker than the soldiers.
- Leg wounds: −1 MP at once and on every later turn.
- Bleeding can down a unit.
- Downed units keep blocking their tile and can't be attacked.
- The attack preview's exact numbers are shown by a **Details** toggle button in the attack panel (first labelled "123", renamed 2026-12-16) instead of a long press: it works the same with touch and mouse and is easier to discover.
- Hidden units still block movement (see LOS limitation).
- Old (version 1) saves are discarded.

### Skirmish line-up

- **Soldiers:** Mira (short bow, agility 60, marksmanship 65) and Bren (crossbow, strength 70, Medicine 55). Each wears a leather jerkin and carries 2 bandages.
- **Enemies:** Bandit (mace), Bandit archer (short bow), Crossbowman (crossbow); health 30 (30 HP), weaker aim than the soldiers, 1 bandage each. They start out of sight.
- **Balance check:** in an AI-vs-AI simulation (40 seeds, the soldiers controlled by the same AI and told where the enemies are), the soldiers won 16, lost 16, and 8 battles didn't finish in 100 rounds; with Bren on a sword they won only 7, so he got the crossbow. After Q22/Q23 the result is 13 won, 16 lost, 11 unfinished, about 32 rounds on average. A human player should do better than the AI. Battles are long (see open-questions I-23).

## How to try it

- `npm run dev`, then open `/?scenario=duel` for a quick 1-vs-1 or `/?seed=42` for the skirmish.
- Select a soldier, tap a visible enemy to open the attack panel, choose Snap/Aimed and a body part, then **Attack**.

## Known limitations

- Placeholder meshes (no CC0 models yet), no sound.
- Projectiles are simple spheres; no hit/death animations beyond falling over.
- No overwatch, no items or crates, no medic kits, no auto-duck toggle.
- AI doesn't coordinate. _(Flanking brutes and retreating enemies since 2026-12-16, see below.)_

## Decisions after the first review (2026-12-04)

- Q22: aimed attacks get +30 % instead of +15 %.
- Q23: a unit that auto-ducked may stand up for free at the start of its next turn.

## Changes after M1

- **Threat preview (2026-12-16, GDD §6, Q24–Q26):** a selected soldier shows red lines from every known enemy that could attack her tile from where it stands, with a badge over that enemy (hit-chance label, gauge, cover shield). The move preview shows the same for the destination tile, plus a crosshair badge over each enemy she could attack from there. Remembered enemies get a dashed line and an "unknown" badge. Rules: `src/core/rules/threat.ts`; drawing: `src/render/threatLayer.ts`.

- **Interrupted moves (2026-12-16, GDD §4.7, Q27, I-24):** a move stops on the tile where an opposing unit that wasn't in view comes into view, for soldiers and enemies alike. Only the walked part is paid for; the unit can act again. The path is planned with the moving side's knowledge (`viewFor`). The game shows "Spotted!" over the unit. The AI thinks again after an interrupted move (moves at most twice). AI-vs-AI simulation (40 seeds): 18 won, 13 lost, 9 unfinished, about 28 rounds on average (before: 13 / 16 / 11, about 33 rounds).
- **Range falloff and bigger map (2026-12-16, combat.md C1, Q29–Q31):** the range penalty past a weapon's effective range doubled to −10 % per tile, so long shots are a gamble (Mira's aimed bow shot at 12 tiles: 67 % → 37 %). The skirmish map grew from 18×18 to 22×22; spawns moved to the new corners and the number of rough patches, crates and walls grows with the area. Squad sight stays (Q31): a soldier may still shoot an enemy that only a squad mate sees. The AI now approaches by walking distance (walls count) instead of straight-line distance, because it got stuck behind walls on the bigger map. AI-vs-AI simulation (40 seeds): 21 won, 18 lost, 1 unfinished (main before this change, same run: 18 / 13 / 9).
- **Terrain explained, Turn (2026-12-16, GDD §6, Q32, Q33):** the move preview names rough ground when the path crosses it ("Rough ground: 2 MP per step"); a tap on a crate, wall or out-of-reach tile says what it is; rough tiles carry low bushes; a **?** button opens a legend of tiles, highlights and markers (`src/ui/legend.ts`, texts in `src/ui/terrainText.ts`). The **Look** button is now **Turn**; its mode text says that attacks from the side or behind crit more often. Threat badges get a red **side**/**back** tag (`Threat.angle`); for the move preview the soldier faces the way of the last step.
- **Enemy roles and retreat (2026-12-16, GDD §4.8, §4.9, Q34–Q36):** the AI now plays by role: brutes (melee) prefer tiles beside or behind a soldier and pick on the most wounded one; archers (ranged) avoid tiles within 2 tiles of a soldier and fall back from them. A unit at or below 1/3 of its max HP retreats to a map edge (away from known enemies, by walking distance), still shooting when it can, and flees there with the new `flee` command (1 MP on an edge tile). A fled unit is removed from the state and from both sides' memory; the player wins when no enemy is left standing. The duel's deserter holds its ground (`holdsGround`), so the duel stays a fight. The view floats "Fled!". AI-vs-AI simulation (40 seeds, soldiers holding their ground): 19 won, 17 lost, 4 unfinished; 9 enemies fled (main before this change: 21 / 18 / 1). Unfinished battles: both sides lost track of each other and guard; a "search" behaviour is a later step.
- **Easier selection (2026-12-16, GDD §6, Q28):** a tap on a unit's figure or health bar selects it (invisible hit area); an enemy bar next to the squad bar lists the enemies in sight and opens the attack panel; walls and crates in front of a unit become see-through.
- **Camera turning and overview (2026-12-16, GDD §6, Q37):** the 90° turns (⟲ ⟳, Q/E) are animated (`IsoCamera.azimuthOffset` settles to 0 in about 0.3 s). A two-finger twist or a right-button drag turns the view freely and settles on the nearest 90° step when released; a small twist (under 45°) springs back, and a dead zone keeps pinch-zooming from turning the view. The **⤢** button (or M) zooms out until the whole map fits (also below the normal minimum zoom) and goes back on a second press; panning, zooming, turning or centring on a soldier ends the overview where it is. While the camera moves, the debug API reports busy.

## Suggested next steps

1. Playtest the numbers (especially aimed vs snap, I-22), then mark them [Decided] in the GDD/combat.md.
2. CC0 low-poly assets and simple animations.
3. Milestone 2: strategic layer (GDD §8).
