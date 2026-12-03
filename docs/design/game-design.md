# Game Design Document

This document is the source of truth for the game rules. Code refers to its sections (`GDD §x.y`).

**Status tags:** each decision is tagged.
- **[Decided]** — the product owner agreed to it.
- **[Proposed]** — a suggestion that waits for review.
- **[Open]** — undecided; see [open-questions.md](open-questions.md).

Change history: see git log. Large changes also get an entry in §9.

---

## 1. Vision

A turn-based squad-tactics game with an isometric view. It runs in the browser on phones and desktops.
The player starts with one soldier, and builds a squad while taking over a map sector by sector.

### 1.1 Design pillars [Proposed]
1. **Every action point counts.** Decisions are made in AP. There are few actions, and each one matters.
2. **Your soldiers are individuals.** Attributes, growth and loss make each soldier personal.
3. **Short sessions.** One tactical battle takes about 10 to 20 minutes, which suits phone play.
4. **Readable at a glance.** Hit chances, AP costs and threats are always visible. There are no hidden rules.

### 1.2 Platforms [Decided]
The game runs in the browser on desktop (mouse/keyboard) and mobile (touch, portrait and landscape).
Every interaction works with touch alone.

### 1.3 Multiplayer [Decided: not now, design must allow it]
Single player only for now. The architecture must not rule out multiplayer later (see ADR-0003).

### 1.4 Setting & tone [Decided]
**Fantasy mercenaries.** The squad is a mercenary band that fights with swords, bows and crossbows. **No magic** [Decided].
In a long campaign, technology moves forward over time, towards gunpowder and later firearms (see issue I-10).

**Era unlock [Decided: by map progress]:** each era belongs to a campaign map. The first map uses the oldest weapons, and the next map brings the next era (§2).

**Weapon eras [Decided: step by step, no jump to modern weapons]:**
| Era | Typical ranged weapons | Status |
|---|---|---|
| 1. Steel | bows, crossbows, thrown weapons | [Decided] start era |
| 2. Early gunpowder | arquebus, matchlock, simple bombs | [Proposed] |
| 3. Flintlock | muskets, pistols | [Proposed] |
| 4. Rifles | breech-loading rifles | [Proposed], only if the campaign gets this long |

Older weapon classes keep a role in later eras. For example, bows stay quiet and fast to reload, while firearms are loud, slow to reload and strong. **[Proposed]**

---

## 2. Game structure

### 2.1 Layers [Proposed]
```
Campaign: map 1 (era 1) → map 2 (era 2) → …
   └─ Strategic layer (map of sectors)
         └─ select sector → Tactical layer (isometric, turn-based battle)
                                 └─ result → back to strategic layer
```

### 2.2 Campaign maps [Decided: progress through maps sets the weapon era]
- The campaign is a series of strategic maps. Each map belongs to one weapon era (§1.4).
- A map counts as finished when its win condition is met (Q4). Then the next map unlocks.
- **[Decided]** Soldiers and their stats carry over to the next map, so the player stays attached to them. Their gear is replaced by the new era's gear.
- **[Proposed]** Money and owned sectors do not carry over. Each map starts a new strategic situation.

## 3. Strategic layer (sector map)

### 3.1 Map [Decided: map with sectors to take over]
- The map is a graph of sectors, each adjacent to some others. **[Proposed]**
- The player can only attack sectors that border sectors they own. **[Proposed]**

### 3.2 Sectors [Proposed]
Each sector has:
- a **type** (e.g. town, outpost, farm, mine, wilderness), which sets its tactical map and its reward;
- an **owner** (player, enemy faction, neutral);
- a **garrison strength** (how many enemies, of what quality);
- a **yield** per strategic turn (money, recruits, equipment or intel).

### 3.3 Strategic time [Decided: turn-based]
The sector map is turn-based. In each strategic turn, the player acts (attacks a sector, moves or recruits), then the enemy factions act.
Sector yields are paid once per strategic turn. **[Proposed]**

### 3.4 Economy and recruiting [Open — Q2]
Recruiting soldiers, buying gear and healing wounded soldiers cost resources. Captured sectors produce those resources.

### 3.5 Enemy reaction [Open — Q3]
Can the enemy counterattack sectors the player owns?

### 3.6 Win and loss [Open — Q4]

---

## 4. Tactical layer (sector battle)

### 4.1 Map [Proposed]
- An isometric tile grid, roughly 20×20 to 40×40 tiles. Each sector type has a hand-made template, varied by procedural changes.
- Tile properties: walkable, movement cost, cover (none/half/full), height level (maybe later), blocks line of sight.
- Interactable objects: crates, doors, terminals.

### 4.2 Turn structure [Decided: player side acts, then the computer side acts]
- **Side-based turns (IGOUGO).** The player moves all their soldiers in any order and can switch between soldiers freely. Then they end the turn, and all NPCs act.
- A soldier can split their AP: move, shoot, move again.
- **Unused AP** — [Decided: some AP carry over]. The exact rule is part of the AP model draft in §4.3.
- **Reactions/overwatch** — [Open — Q6], also part of the AP model draft in §4.3.

### 4.3 Action points [Decided: AP per round, derived from agility; some unused AP carry over]

**Status:** the whole AP model below is a **draft for discussion [Proposed]**. The open points are listed as A1–A5 at the end.

#### 4.3.1 Budget per turn
- Each soldier gets AP at the start of their side's turn.
- **Formula:** `AP = 6 + floor(agility / 20)`, which gives 6 to 11 AP for agility 0 to 100. A base value plus a small agility bonus keeps agility from becoming the only stat that matters (issue I-1).
- **Modifiers:** −1 AP per 25 % of HP lost, −1 or −2 AP when carrying too much weight. A soldier always keeps at least 3 AP, so they can still act.

#### 4.3.2 Spending
- The player switches between soldiers freely and spends AP in any order. A soldier can split their AP: move, attack, move again.
- Costs are in the table in §4.4.

#### 4.3.3 Leftover AP — "ready AP"
AP that a soldier doesn't spend in their own turn become **ready AP**:
1. **During the enemy turn**, ready AP can be spent on **reactions** (see overwatch below).
2. **At the start of the next own turn**, the ready AP that are still left carry over, **up to 2**, and are added to the new budget.

So holding back gives flexibility twice: first as a reaction, otherwise as a small bonus in the next turn.

#### 4.3.4 Overwatch (reactions)
**Overwatch** means a soldier watches an area during the enemy's turn and attacks automatically when an enemy moves into view.
Without overwatch, the player can only watch the enemy turn; enemies can walk right past a waiting archer.
- The player gives the **overwatch order** to a soldier who has ready AP left.
- During the enemy turn, the first enemy that moves inside the soldier's view and range triggers a snap attack, which costs the normal snap attack AP from ready AP.
- If the soldier still has enough ready AP, they can react again.
- The AI can use overwatch in the same way.

#### 4.3.5 Example
Mira has agility 60 → 6 + 3 = **9 AP**.
- **Turn 1:** she moves 3 tiles (3 AP) and makes a snap bow shot (3 AP). 3 AP are left, and she goes on overwatch.
- **Enemy turn:** a bandit runs out of cover and Mira shoots (3 ready AP). 0 AP are left.
- **Turn 2:** she has 9 AP again. If no bandit had shown up, she would have carried 2 of the 3 ready AP over and started with **11 AP**.

#### 4.3.6 Open points in the AP model
- **A1** — Are small numbers (6–11 AP) right? Small numbers fit pips on a phone screen. Larger numbers (e.g. 20–30, like Jagged Alliance) allow finer costs.
- **A2** — Is "ready AP" (react first, then carry over up to 2) the right leftover rule? Alternatives: carry over only, or react only.
- **A3** — Overwatch as an explicit order (draft), or automatic reactions for every soldier with ready AP?
- **A4** — Should wounds and weight lower AP (draft: yes)?
- **A5** — Is a cap of 2 carried AP right? Or a share, e.g. half of the leftover?

### 4.4 Actions and AP costs [Proposed — initial values, tune in playtests]
| Action | AP | Notes |
|---|---|---|
| Move 1 tile (orthogonal) | 1 | Rough terrain ×2. Diagonal moves are allowed and cost 1.5 (rounded per path). |
| Change stance (crouch/stand) | 1 | Crouching improves cover and accuracy. |
| Melee attack (adjacent) | 3 | Strength adds damage. |
| Ranged attack (snap) | 3 | Bow, crossbow, thrown weapon; later firearms. |
| Ranged attack (aimed) | 5 | +accuracy |
| Reload | 2 | Crossbows and early firearms cost more AP to reload than bows. |
| Open crate / door | 2 | |
| Use item (bomb, potion) | 3–4 | |
| Treat wound | 3–5 | Adjacent wounded soldier (or self) regains HP. Not possible on downed soldiers (§5.3). AP cost and healing depend on Medicine and on the item: bandage or medic kit (§5.5). |
| Overwatch | 0 to give the order | Reaction attacks are paid from ready AP (§4.3.4), if Q6 = yes |

### 4.5 Soldier attributes [Decided: individual attributes; this list is Proposed]
Range 1 to 100.
| Attribute | Effect |
|---|---|
| **Agility** | AP bonus, chance to dodge, sneaking |
| **Marksmanship** (precision) | Hit chance with ranged weapons (bows, crossbows, throwing, later firearms) |
| **Strength** | Carry weight, melee damage and hit chance, throwing range, drawing heavy bows |
| **Health** | Hit points |
| **Perception** | Sight range, spotting hidden enemies |
| **Medicine** [Decided] | Treating wounds: faster and stronger healing in a fight, shorter recovery after a fight (§5.5) |
| **Willpower** | Resistance to panic and suppression (optional, maybe later) |

Plus **derived values**: HP, carry capacity, sight range.

### 4.6 Combat [Proposed]
- **Hit chance** = marksmanship-based value + weapon accuracy − distance penalty − target cover − target stance, clamped to 5–95 %. The chance is shown **before** the player confirms the shot.
- Damage is a range per weapon, reduced by armor.
- Melee attacks need an adjacent target. Their hit chance uses strength and agility instead of marksmanship. **[Proposed]**
- A soldier at 0 HP is **downed**, not killed (§5.3). A downed soldier cannot act for the rest of the battle. This matters a lot while the squad is one soldier.
- All randomness uses the seeded RNG in the game state (ADR-0003).

### 4.7 Line of sight & fog of war [Proposed]
- Every soldier has a sight radius. The player sees only what their soldiers see. Tiles that were seen earlier show the terrain but not the units on it.
- Walls and full cover block line of sight. Half cover does not.
- The AI follows the same rules: it does not see through fog. This matters for fairness and for multiplayer later.

### 4.8 Victory and defeat in a sector [Proposed]
- **Win:** all enemies are eliminated or flee.
- **Lose:** all soldiers are downed or killed, or the player retreats. A soldier can only retreat from a map edge tile.

### 4.9 Enemy AI [Proposed]
Simple utility-based AI. It scores the options each turn: take cover, shoot, advance, flank, retreat when hurt.
The AI uses the same `Command`s as the player.

---

## 5. Squad & progression

### 5.1 Squad [Decided: start with one soldier]
- The player starts with **one** soldier. See issue I-2 for risks.
- Maximum squad size in one battle: [Open — Q5]. Suggestion: 6.

### 5.1a Making soldiers unique [Decided: soldiers carry over; Proposed: more ideas later]
Soldiers carry over between campaign maps (§2.2), so the player becomes attached to them. More ways to make each soldier unique can come later.
Ideas to look at then **[Proposed]**:
- personality traits with small bonuses and drawbacks;
- scars or marks from serious injuries;
- a battle record: kills, battles survived, sectors taken;
- the player can rename soldiers and change how they look.

### 5.2 Growth [Decided: experience points lead to level ups]
- **[Decided]** Soldiers earn **experience points (XP)**. Enough XP gives a **level up**.
- **[Proposed]** XP comes from hits and kills, healing, taking objectives and winning a battle.
- **[Open — Q8b]** What a level up gives. Two options are under discussion:
  - **(a) Free points:** each level up gives points that the player puts into any attributes.
  - **(b) Use-based growth + traits:** attributes grow from what the soldier does (shooting raises marksmanship, treating wounds raises medicine). Level ups give a choice of **special traits** instead (e.g. "Steady hand": +10 % hit chance on aimed attacks).
- **[Proposed]** Option (b). See issue I-14 for its risks and fixes.

### 5.3 Death, injury and recovery [Decided: downed, then injured; no permadeath]
- **[Decided]** A soldier at 0 HP is **downed**. They cannot be used for the rest of the battle; no one can revive them during the fight.
- **[Decided]** A downed soldier needs a **medic** to recover. The medic can be:
  - a soldier with a high enough **Medicine** attribute (§4.5, §5.5), or
  - a special location on the strategic map (e.g. a healer's house, temple or field hospital sector).
- **[Decided]** Taking hits has a cost after the fight: **recovery time**. This rewards players who avoid getting hit.
- **[Proposed]** Recovery time, in strategic turns, grows with the damage taken in the battle:
  - not hit: ready again at once;
  - wounded but standing: a short recovery (e.g. 1 turn per 25 % of HP lost);
  - downed: a long recovery, which a medic shortens. Without a medic the soldier recovers only slowly, or only at a healer location.
- **[Decided]** In a fight, a soldier can **treat a wounded soldier** who is still standing, which gives back HP (AP table §4.4).
- **[Proposed]** Recovery time is based on the HP missing at the **end** of the battle, so a medic who heals during the fight also shortens recovery.
- **[Proposed]** Downed soldiers do not die, even if enemies attack them again (no permadeath, §5.3).
- **[Proposed]** If the squad loses the battle, its downed soldiers are still rescued; the cost is time, injuries and maybe lost equipment.
- See issue I-11 for the risk when the whole squad is downed.

### 5.4 Equipment [Proposed]
A small inventory: weapon, armor, 2 to 4 item slots, and a weight limit set by strength.
Crates contain loot.

### 5.5 Medicine and medic supplies [Decided: Medicine is an attribute; Proposed: numbers]
- **[Decided]** **Medicine** is an attribute (1 to 100), like agility. Every soldier can treat wounds; Medicine sets how well and how fast.
- **[Decided]** Which tool is used also matters: a **bandage** is quick but heals little; a **medic kit** heals more but takes longer. How much faster or slower depends on Medicine.
- **[Proposed]** First numbers to tune in playtests:
  | Tool | AP cost | HP healed |
  |---|---|---|
  | Bandage | 3, or 2 with Medicine ≥ 60 | 10 % of max HP × (0.5 + Medicine/100) |
  | Medic kit | 5, or 4 with Medicine ≥ 60 | 25 % of max HP × (0.5 + Medicine/100) |
- **[Proposed]** Bandages and kits are used up. A soldier carries a few, and they are refilled between battles in owned sectors. Without a limit, a medic could heal forever, and fights would lose their tension (issue I-13).
- **[Proposed]** A soldier who treats themself heals 50 % less.
- **[Proposed]** After a battle, the soldier with the highest Medicine shortens the squad's recovery time. Treating a **downed** soldier needs Medicine ≥ 40; otherwise only a healer location helps.

---

## 6. Controls & UX [Proposed]

- **Select / act:** tap a soldier to select them. Tap a tile to see the path and AP cost. Tap the same tile again to confirm. Desktop uses the same flow; hover adds a preview.
- **Camera:** pan by drag, zoom by pinch or wheel. Rotate the view in 90° steps, which shows units that walls hide.
- **Occlusion:** walls and roofs between the camera and units become see-through or cut away.
- **UI:** HTML overlay with big touch targets (at least 44 px). Action bar at the bottom. AP shown as pips.
- **Undo:** a move that revealed nothing new can be undone.

---

## 7. Art direction [Decided: low-poly 3D]
Low-poly 3D models seen through an orthographic camera at an isometric angle. The camera can rotate in 90° steps.
Prototypes use CC0 fantasy asset packs (glTF). The engine is three.js (ADR-0002).

## 8. Scope plan [Proposed]
1. **Milestone 0 — Tech spike:** an isometric grid rendered on a phone, tap-to-move with a path preview.
2. **Milestone 1 — Vertical slice:** one tactical battle. 1 to 2 soldiers against 3 to 4 enemies. Move, shoot, cover, LOS, a basic AI, win and lose.
3. **Milestone 2 — Strategic layer:** a map with 5 to 8 sectors, conquering them, recruiting one more soldier.
4. **Milestone 3 — Progression and economy.**
5. **Later:** multiplayer (hotseat first, then online).

## 9. Decision log
| Date | Decision | Ref |
|---|---|---|
| 2026-12-03 | Initial design draft from the product owner's requirements | — |
| 2026-12-03 | Setting: fantasy mercenaries; weapons may modernise over a long campaign | §1.4, Q11 |
| 2026-12-03 | Art style: low-poly 3D, so the engine is three.js | §7, Q10, ADR-0002 |
| 2026-12-03 | No magic | §1.4, Q16 |
| 2026-12-03 | Weapon era unlocks by campaign map: first map uses the oldest weapons | §1.4, §2.2, Q15 |
| 2026-12-03 | Downed soldiers are out for the rest of the battle, need a medic (skill or map location); hits cost recovery time | §5.3, Q17 |
| 2026-12-03 | Soldiers and stats carry over between maps; gear is replaced by the new era's | §2.2, Q18 |
| 2026-12-03 | Medic skill heals wounded (not downed) soldiers during a fight | §5.3, §4.4 |
| 2026-12-03 | Medicine is an attribute; bandage vs medic kit, speed depends on Medicine | §4.5, §5.5, Q19 |
| 2026-12-03 | Some unused AP carry over; full AP model drafted for discussion | §4.3 |
| 2026-12-03 | Growth through XP and level ups; level-up mechanic still open | §5.2, Q8 |
| 2026-12-03 | Weapons modernise in steps (steel → early gunpowder → flintlock → rifles) | §1.4, I-10 |
| 2026-12-03 | Strategic map is turn-based | §3.3, Q1 |
| 2026-12-03 | 0 HP means downed, then injured (no permadeath) | §5.3, Q9 |
