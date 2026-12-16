# Combat Design

This document defines how an attack is resolved. It belongs to [game-design.md](game-design.md) §4.6, and uses the same status tags: [Decided], [Proposed], [Open].
Decisions are also listed in the GDD decision log (§9).

**Implemented in Milestone 1:** the exact formulas and numbers the game uses now (all [Proposed]) are in [docs/milestones/M1-vertical-slice.md](../milestones/M1-vertical-slice.md#attacks-gdd-44-combatmd-c1c8) and `src/core/balance.ts`. Differences from the proposals below: every hit bleeds and a critical adds a second wound; melee attacks can be aimed too; the exact numbers open with a **Details** button instead of a long press; the per-soldier auto-duck switch comes later.

## How an attack resolves [Proposed order]

```
1. Hit roll    → hit / miss                       (C1, C7)
2. Body part   → head / torso / legs              (C3)
3. Critical    → ×1.5 damage + bleeding           (C5)
4. Damage      → weapon damage range              (C2)
5. Armor       → % reduction on that body part,   (C4)
                 lowered by armor piercing
6. Effects     → bleeding, leg wound (−MP), head-hit effects
```

## C1 — Hit chance [Decided: factors; Proposed: numbers]

- **[Proposed]** `hit % = base from marksmanship + weapon accuracy + aimed bonus − range penalty − cover − target stance − target dodge − own wound penalty`, clamped to 5–95 %.
- **Range [Decided, Q29]:** past a weapon's effective range the hit chance falls off steeply, so long shots stay possible but are a gamble and getting close matters. **[Proposed]** −10 % per tile beyond the effective range.
- **Spotting [Decided, Q31]:** a soldier may shoot an enemy that only a squad mate sees, if the shooter's own line of fire is clear (no extra penalty).
- For melee, strength and agility replace marksmanship, and range and cover don't apply. **[Proposed]**
- **[Decided, Q22]** Aimed attacks get a clearly bigger hit bonus than snap attacks, so aiming competes with two snap shots. **[Proposed]** Aimed bonus +30 %.
- **Stance [Decided]:** a soldier is either **standing** or **ducked**. Ducked: harder to hit and better cover, but moving costs more (GDD §4.4).
- **Dodge from agility [Decided]:** at most **−10 % hit chance at agility 100** (linear: agility / 10). Kept small on purpose so agility doesn't become too strong (issue I-1).
- **Defensive traits [Decided: they exist; Proposed: examples]:** traits learned at level up (GDD §5.2) can make a soldier harder to hit or reduce damage. Examples:
  - _Evasive:_ −10 % hit chance against this soldier while they are not ducked.
  - _Tough:_ 15 % chance to shrug off a hit (half damage, no bleeding).
  - Defensive traits must not stack with each other or with agility dodge beyond about −25 % in total.

## C2 — Weapon damage [Decided: one value + armor piercing]

- **[Decided]** Each weapon has **one damage range** (no damage types). Some weapons have an **armor piercing** value.
- **[Proposed]** Armor piercing lowers the target's armor percentage by its value: e.g. a crossbow bolt with armor piercing 20 against plate with 40 % armor → 20 % reduction.
- **[Proposed]** Strength adds damage to melee weapons and to bows that need a strong draw, not to crossbows.
- **[Proposed]** First values:
  | Weapon    | Damage | Armor piercing | Notes                        |
  | --------- | ------ | -------------- | ---------------------------- |
  | Short bow | 8–12   | 0              | quiet, no reload             |
  | Long bow  | 10–15  | 10             | needs strength               |
  | Crossbow  | 12–18  | 20             | reload 2 AP                  |
  | Sword     | 10–14  | 0              | melee                        |
  | Mace      | 9–13   | 25             | melee                        |
  | Spear     | 10–13  | 10             | melee, reach 2 tiles? (open) |

## C3 — Body parts [Decided: head / torso / legs]

- **[Decided]** Three body parts: **head, torso, legs.**
- **[Proposed]** An **aimed** attack lets the player choose the part (one optional extra tap; the default is the torso). Snap attacks hit a random part: torso 70 %, legs 20 %, head 10 %.
  | Body part | Hit chance | Damage | Extra effect                                                                       |
  | --------- | ---------- | ------ | ---------------------------------------------------------------------------------- |
  | Torso     | ±0         | ×1.0   | —                                                                                  |
  | Head      | −25 %      | ×1.5   | +10 % critical chance                                                              |
  | Legs      | −10 %      | ×0.75  | Target loses 1 MP per leg wound until the end of the battle (ties into GDD §4.3.1) |

## C4 — Armor [Decided: percentage reduction]

- **[Decided]** Armor reduces damage by a **percentage**.
- **[Proposed]** Armor covers body parts: helmet → head, body armor → torso, greaves → legs.
- **[Proposed]** Armor has weight, so heavy armor costs MP (GDD §4.3.1).
- **[Proposed]** First values: leather 15 %, chain mail 30 %, plate 45 %. Armor piercing lowers the percentage (C2), never below 0 %.
- **[Proposed]** Armor doesn't wear down in the first milestones.

## C5 — Critical hits [Decided: flank and behind raise the chance]

- **[Proposed]** A critical hit does ×1.5 damage and always causes bleeding.
- **[Proposed]** Critical chance: 5 % base + marksmanship / 20 + 10 % for a head hit.
- **[Decided]** Attacks from the **flank** or from **behind** raise the critical chance. **[Proposed]** +10 % from the flank, +20 % from behind.
- **[Decided]** Every unit faces a direction. The player can choose where a soldier looks at the end of a move (GDD §6).

## C6 — Survivability [Decided: balancing target, not a hard rule]

- **[Decided]** A single hit **may** down a soldier if the weapon is strong enough. There is no special protection rule.
- **[Decided]** Balancing target: a **starting soldier survives about 3–4 typical hits** from common early-game weapons (short bow, sword). Instant downs should be rare, especially early in the game.
- **[Proposed]** Starting HP about 40 (with health 50): a short bow hit to the torso does 8–12, so a soldier survives 3 to 5 hits. Head hits and criticals make it faster.
- Later eras (GDD §1.4) bring stronger weapons. Armor and HP from growth should keep pace, so the target roughly holds.

## C7 — Hit or miss [Decided: no grazes]

- **[Decided]** An attack hits or misses. There are no grazes.

## C8 — Reactions without the overwatch trait [Decided: auto-duck; early enemies lack overwatch]

- **[Decided]** **Auto-duck:** when a soldier who is standing is attacked, they automatically switch to the ducked stance **before** the hit roll, if they have MP left.
  - **[Proposed]** This costs 1 leftover MP, which then can't carry over to the next turn (GDD §4.3.2). It happens once per enemy turn.
  - **[Decided, Q23]** A soldier who auto-ducked may **stand up for free** at the start of their next turn, so auto-duck costs only that 1 MP. The free stand-up lasts until the soldier changes stance or the turn ends.
  - **[Proposed]** The player can switch auto-duck off per soldier (e.g. to keep the MP).
- **[Decided]** Enemies in the first sectors don't have the overwatch trait either.
- Overwatch stays a trait (GDD §4.3.3).

## C9 — Attack preview [Decided: labels only]

- **[Decided]** The attack preview shows **labels plus a visual gauge**, not numbers.
- **[Proposed]** A long press shows the exact numbers (issue I-17).
- **[Proposed]** Labels:
  - Hit chance: _almost certain_ (≥ 85 %), _likely_ (60–84 %), _uncertain_ (35–59 %), _unlikely_ (15–34 %), _very unlikely_ (< 15 %).
  - Damage: _light / moderate / heavy / may down the target_.
  - Critical chance: shown as an icon when it is raised (flank, behind, head).
