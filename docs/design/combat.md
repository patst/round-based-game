# Combat Design (discussion)

This document works out how an attack is resolved. It belongs to [game-design.md](game-design.md) §4.6, and uses the same status tags: [Decided], [Proposed], [Open].
Once a combat question is decided, it is recorded here and listed in the GDD decision log (§9).

## Decided so far
- **No instant knock-out:** one hit can't take a soldier from full health to downed. **[Decided]**
- Wounded soldiers bleed. Treatment in a fight stops the bleeding and never restores fully. **[Decided]** (GDD §4.6, §5.5)
- Downed soldiers are out for the rest of the battle and don't die. **[Decided]** (GDD §5.3)
- Overwatch is a trait. Early soldiers without reactions (issue I-15) is a problem to solve here. **[Decided]**
- Attacks cost AP: snap 2, aimed 3, melee 2 (GDD §4.4). **[Proposed]**
- All randomness uses the seeded RNG. **[Decided]**

## How an attack resolves — proposed order
```
1. Hit roll        → miss / graze / hit / critical
2. Body part       → where the hit lands (aimed or random)
3. Damage roll     → weapon damage (+ strength for melee and bows)
4. Armor           → reduces damage depending on damage type and armor on that body part
5. Safeguard       → no instant knock-out from full health (C6)
6. Effects         → bleeding, wound effects of the body part, critical effects
```
The player sees steps 1–2 as numbers **before** confirming the attack (pillar 4: readable).

## Factors to decide

### C1 — Hit chance
**[Proposed]** `hit % = base from marksmanship + weapon accuracy + aimed bonus − range penalty − cover − target stance − own wound penalty`, clamped to 5–95 %.
For melee, strength and agility replace marksmanship, and range and cover don't apply.
Open: should the target's *agility* (dodge) lower the hit chance? Should elevation or darkness count? Suggestion: dodge yes, but small; darkness later.

### C2 — Weapon damage
**[Proposed]** Each weapon has a damage range (e.g. short bow 6–10, crossbow 9–14, longsword 8–12) and a **damage type**:
- **Pierce:** arrows, bolts, spears, later bullets. Strong against light armor.
- **Cut:** swords, axes. Strong against unarmored targets, weak against plate.
- **Blunt:** maces, hammers. Weaker damage, but partly ignores armor.

Strength adds damage to melee weapons and to bows that need a strong draw (not to crossbows: those are mechanical).
Open: are three damage types worth the complexity? The alternative is a single damage value plus "armor piercing" on some weapons.

### C3 — Aiming at body parts
**[Proposed]** With an **aimed** attack, the player can choose a body part. Snap attacks hit a random part (mostly the torso).
| Body part | Hit chance | Damage | Extra effect |
|---|---|---|---|
| Torso (default) | ±0 | ×1.0 | — |
| Head | −25 % | ×1.5 | Higher critical chance |
| Arms | −10 % | ×0.75 | Lower accuracy for the target until treated |
| Legs | −10 % | ×0.75 | Fewer MP for the target until treated |

This fits the movement system: a leg hit slows a soldier down, without killing them faster.
On a phone, the body part is a second tap on a small soldier figure in the attack panel. The default is the torso, so the extra tap is optional.
Open: four body parts, or only head / body / legs?

### C4 — Armor
**[Proposed]** Armor reduces damage by a flat value per hit, depending on the damage type. Example: a leather vest −2 against cut and −1 against pierce. Plate −5 against cut, −3 against pierce, −1 against blunt.
- Armor covers body parts: helmet → head, armor → torso, greaves → legs.
- Armor has weight, so heavy armor costs MP (GDD §4.3.1). That keeps it a real trade-off.
- Open: does armor wear down during a fight or a campaign? Suggestion: no, not for the first milestones.

### C5 — Critical hits
**[Proposed]** A hit can be **critical**. Base chance: 5 %, plus a bonus from marksmanship, aiming at the head, and attacking from the flank or behind.
A critical hit does ×1.5 damage and always causes bleeding.
Open: should armor block critical effects? Should flanking matter at all? Flanking makes positioning (and MP) more important.

### C6 — No instant knock-out
**[Decided]** A single hit can't empty the health bar. How it works is open:
- **(a) Damage cap:** one hit can take at most 60 % of max HP.
- **(b) Last stand:** a hit that would down a soldier who had more than 50 % HP leaves them at 1 HP instead. **(Suggestion: b)**, because big hits still feel big.
- **(c) Both, depending on the difficulty setting.**
Note: the rule should apply to enemies too. Otherwise players feel the AI is protected while they are not, or the other way round.

### C7 — Misses and grazes
**[Proposed]** A miss close to the hit chance becomes a **graze**: a small amount of damage, no bleeding. This reduces the frustration of missing a 90 % shot (issue I-6).
A real miss can hit something behind the target? Suggestion: not now.

### C8 — Reactions without the overwatch trait (issue I-15)
- **(a)** Overwatch is one of the first traits that can be picked (level 2).
- **(b)** Every soldier has a weak basic reaction (−20 % hit chance); the trait makes it strong.
- **(c)** Every soldier can *duck* as a reaction: when shot at, they automatically crouch if they have MP left. Defensive only, no attacks.

Suggestion: **(a) and (c)**. A defensive reaction helps early soldiers without making overwatch less special.

### C9 — Showing the numbers
**[Proposed]** Before confirming an attack, the player sees: the hit chance, the body part, the expected damage range after armor, and the critical chance.
Open: show the exact numbers, or only labels like "likely / unlikely"? Suggestion: exact numbers, with a simple mode later.
