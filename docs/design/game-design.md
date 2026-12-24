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

**Distribution [Decided]:** a private hobby project for now. The target is a website that can be installed as a **PWA** (Progressive Web App), including offline play. App stores are not planned.

### 1.3 Multiplayer [Decided: not now, design must allow it]

Single player only for now. The architecture must not rule out multiplayer later (see ADR-0003).

### 1.4 Setting & tone [Decided]

**Fantasy mercenaries.** The squad is a mercenary band that fights with swords, bows and crossbows. **No magic** [Decided].
In a long campaign, technology moves forward over time, towards gunpowder and later firearms (see issue I-10).

**Era unlock [Decided: by map progress]:** each era belongs to a campaign map. The first map uses the oldest weapons, and the next map brings the next era (§2).

**Weapon eras [Decided: step by step, no jump to modern weapons]:**

| Era                | Typical ranged weapons            | Status                                          |
| ------------------ | --------------------------------- | ----------------------------------------------- |
| 1. Steel           | bows, crossbows, thrown weapons   | [Decided] start era                             |
| 2. Early gunpowder | arquebus, matchlock, simple bombs | [Proposed]                                      |
| 3. Flintlock       | muskets, pistols                  | [Proposed]                                      |
| 4. Rifles          | breech-loading rifles             | [Proposed], only if the campaign gets this long |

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

### 3.2 Sectors [Decided: sector types with yields; Proposed: details]

Each sector has:

- a **type**, which sets its tactical map and what it gives the owner;
- an **owner** (player, enemy faction, neutral);
- a **garrison strength** (how many enemies, of what quality).

| Sector type                           | Gives the owner                                                           | Status     |
| ------------------------------------- | ------------------------------------------------------------------------- | ---------- |
| **Town / city**                       | **Gold** each strategic turn; a **tavern** to hire new soldiers           | [Decided]  |
| **Hospital** (healer's house, temple) | Faster recovery for soldiers resting there; treats downed soldiers (§5.3) | [Decided]  |
| **Workshop** (forge, fletcher)        | **Supplies** each strategic turn                                          | [Decided]  |
| **Stronghold**                        | The enemy's main base. Capturing it finishes the map (§3.6)               | [Decided]  |
| Wilderness, outpost                   | Nothing or little; access to other sectors                                | [Proposed] |

### 3.3 Strategic time [Decided: turn-based]

The sector map is turn-based. In each strategic turn, the player acts (attacks a sector, moves or recruits), then the enemy factions act.
Sector yields are paid once per strategic turn. **[Proposed]**
**[Decided]** Time costs money: soldiers are paid **wages** every strategic turn (§3.4). Waiting for recovery therefore has a real cost.

### 3.4 Economy and recruiting [Decided: two resources]

| Resource     | Comes from | Pays for                                                      |
| ------------ | ---------- | ------------------------------------------------------------- |
| **Gold**     | towns      | wages per strategic turn, hiring new soldiers                 |
| **Supplies** | workshops  | items: arrows and bolts, bandages, medic kits, weapons, armor |

- **[Decided]** Supplies are the only way to get items. Shops and workshops take supplies, not gold.
- **[Decided]** New soldiers are **hired in towns** (taverns) for gold. Better towns offer better recruits. **[Proposed]**
- **[Proposed]** Hospitals speed up recovery of soldiers resting there. Hospital care costs nothing extra.
- **[Proposed]** The first sector the player owns is a small town, so there is income from the start.
- **[Decided]** A soldier is paid **wages from the moment they are hired**, every strategic turn, also while recovering.
- **[Decided]** The player can **dismiss** a soldier at any time to lower their expenses.
  - **[Proposed]** A dismissed soldier goes back to the tavern of the nearest owned town and can be hired again for a few strategic turns, at their old level. After that they are gone.
- **[Proposed]** The **starting soldier** is the band's leader: they cost no wages and can't be dismissed. The game can't get stuck without a fighter (issue I-19).
- **[Proposed]** If the player still can't pay wages: unpaid soldiers refuse to fight until paid, and leave after 3 strategic turns without pay.
- **Later [Idea]:** supplies could also be bought with real money. See issue I-20 before deciding.

### 3.5 Enemy reaction [Decided: no counterattacks for now]

The enemy does not attack sectors the player owns. A captured sector stays captured. Counterattacks may be added later.
**[Proposed]** Enemy factions still act in their own turn: they reinforce their remaining garrisons slowly, so the map does not stand still.

### 3.6 Win and loss [Decided]

- **[Decided]** A map is won by **capturing the enemy stronghold**. That unlocks the next map and its weapon era (§2.2). The player decides how many other sectors to take first.
- **[Decided]** There is **no hard loss.** Lost battles cost time, wages, recovery turns and maybe gear, but the player can always try again.

---

## 4. Tactical layer (sector battle)

### 4.1 Map [Proposed]

- An isometric tile grid, roughly 20×20 to 40×40 tiles. Each sector type has a hand-made template, varied by procedural changes.
- Tile properties: walkable, movement cost, cover (none/half/full), blocks line of sight.
- **[Proposed, M1]** Tile kinds: grass (cost 1), rough (cost 2), cover — crates or low walls (half cover, not walkable, doesn't block sight), wall (full cover, blocks sight). How cover is decided: [M1 milestone](../milestones/M1-vertical-slice.md#cover-gdd-41-combatmd-c1).
- **Height [Decided: later, not in Milestone 1].** Maps are flat at first. Each tile already stores a height value (0), so hills, walls and towers can be added later without changing the data format.
- Interactable objects: crates, doors, terminals.

### 4.2 Turn structure [Decided: player side acts, then the computer side acts]

- **Side-based turns (IGOUGO).** The player moves all their soldiers in any order and can switch between soldiers freely. Then they end the turn, and all NPCs act.
- A soldier can mix moving and acting: move, shoot, move again.
- Leftover points and reactions: see §4.3.

### 4.3 Movement points and action points [Decided: two separate budgets; Proposed: numbers]

**[Decided]** Each soldier has **two budgets** per turn instead of one AP pool. Moving can no longer buy extra attacks, so agility does not decide everything (issue I-1).

| Budget                   | Pays for                                                                   | Set by                                           |
| ------------------------ | -------------------------------------------------------------------------- | ------------------------------------------------ |
| **Movement points (MP)** | moving, changing stance                                                    | agility, lowered by wounds and weight            |
| **Action points (AP)**   | attacks, reloading, opening crates and doors, using items, treating wounds | the same for every soldier; traits can change it |

Both are small numbers, shown as two rows of pips on the screen (boots for MP, a hand or blade for AP). **[Decided: small numbers]**

#### 4.3.1 Budget per turn [Proposed]

- **MP** = `3 + floor(agility / 20)`, which gives 3 to 8 MP for agility 0 to 100.
  - **[Decided]** Wounds lower MP, **even after bandaging**: −1 MP per 25 % of max HP lost. HP that a medic kit restores counts back.
  - **[Decided]** Heavy loads lower MP: items have a weight (§5.4). −1 MP above the carry limit, −2 MP above 1.5× the limit.
  - A soldier who can stand always keeps at least 1 MP.
- **AP** = **4** for everyone. Wounds and weight do not change AP.
- **No conversion [Decided, for now]:** AP and MP can't be turned into each other. A dash (AP → MP) may come back later as a trait.

#### 4.3.2 Leftover points [Decided: at least 2 MP carry over; Proposed: the rest]

- **Leftover MP:** up to **2 MP** carry over to the next turn. **[Decided: at least 2]**
- **Leftover AP [Decided]:** do **not** carry over. Only a soldier with the overwatch trait can use leftover AP, for reactions during the enemy turn (§4.3.3). All other leftover AP are discarded at the end of the turn.

#### 4.3.3 Overwatch [Decided: a trait that soldiers can learn]

**Overwatch** means a soldier watches an area during the enemy's turn and attacks automatically when an enemy moves into view.

- **[Decided]** Overwatch is a **trait** that a soldier can learn at a level up (§5.2), like other traits.
- **[Proposed]** A soldier with the trait gives the overwatch order (0 AP). During the enemy turn, the first enemy that moves inside the soldier's view and range triggers a snap attack, paid from leftover AP. If enough AP are left, they can react again.
- **[Proposed]** Enemies with the trait (e.g. veteran archers) can do the same.
- See issue I-15: without the trait, nobody can react, especially early in the game. **[Decided]** This gets solved as part of the combat design ([combat.md](combat.md)).

#### 4.3.4 Example

Mira: agility 60 → **6 MP**, **4 AP**.

- **Turn 1:** she moves 4 tiles (4 MP) and makes a snap bow shot (2 AP). She has 2 MP and 2 AP left. She has the overwatch trait and goes on overwatch.
- **Enemy turn:** a bandit runs out of cover. Mira shoots (2 AP). She is hit by an arrow and loses 30 % of her HP.
- **Turn 2:** MP = 6 − 1 (wound) + 2 (carried over) = **7 MP**, **4 AP**. She bandages herself (1 AP), which stops the bleeding, but the wound still costs her 1 MP.

### 4.4 Actions and costs [Proposed — initial values, tune in playtests]

| Action                          | Cost                   | Notes                                                                                                                 |
| ------------------------------- | ---------------------- | --------------------------------------------------------------------------------------------------------------------- |
| Move 1 tile (orthogonal)        | 1 MP                   | Rough terrain ×2. Diagonal moves are allowed and cost 1.5 MP (rounded per path).                                      |
| Change stance (standing/ducked) | 1 MP                   | Ducked: harder to hit, better cover; moving while ducked costs 2 MP per tile. Auto-duck when attacked (combat.md C8). |
| Melee attack (adjacent)         | 2 AP                   | Strength adds damage.                                                                                                 |
| Ranged attack (snap)            | 2 AP                   | Bow, crossbow, thrown weapon; later firearms.                                                                         |
| Ranged attack (aimed)           | 3 AP                   | +accuracy, choose a body part (combat.md C3)                                                                          |
| Reload                          | 1–2 AP                 | Bow 0 (part of the attack), crossbow 2, early firearms 2+.                                                            |
| Open crate / door               | 1 AP                   |                                                                                                                       |
| Use item (bomb, potion)         | 2 AP                   |                                                                                                                       |
| Treat wound: bandage            | 1–2 AP                 | Stops bleeding (§4.6). See §5.5.                                                                                      |
| Treat wound: medic kit          | 2–3 AP                 | Stops bleeding and restores some HP. See §5.5.                                                                        |
| Overwatch                       | 0 AP to give the order | Needs the trait. Reactions are paid from leftover AP (§4.3.3).                                                        |

### 4.5 Soldier attributes [Decided: individual attributes; this list is Proposed]

Range 1 to 100.

| Attribute                    | Effect                                                                                               |
| ---------------------------- | ---------------------------------------------------------------------------------------------------- |
| **Agility**                  | Movement points (§4.3), small dodge chance (at most −10 % hit chance at 100, combat.md C1), sneaking |
| **Marksmanship** (precision) | Hit chance with ranged weapons (bows, crossbows, throwing, later firearms)                           |
| **Strength**                 | Carry weight, melee damage and hit chance, throwing range, drawing heavy bows                        |
| **Health**                   | Hit points                                                                                           |
| **Perception**               | Sight range, spotting hidden enemies                                                                 |
| **Medicine** [Decided]       | Treating wounds: faster and stronger healing in a fight, shorter recovery after a fight (§5.5)       |
| **Willpower**                | Resistance to panic and suppression (optional, maybe later)                                          |

Plus **derived values**: HP, carry capacity, sight range.

### 4.6 Combat [Decided: main factors; details in [combat.md](combat.md)]

Combat has its own design document: [combat.md](combat.md). Its decided rules so far:

- **[Decided]** Factors: hit chance (marksmanship, weapon, aiming, range, cover, stance, small agility dodge), one damage value plus armor piercing, three body parts (head, torso, legs), armor as a percentage, criticals raised by flank and rear attacks, hit or miss (no grazes). See [combat.md](combat.md).
- **[Decided]** Strong weapons may down a soldier in one hit. Balancing target: a starting soldier survives about 3–4 typical early-game hits (combat.md C6).
- **[Decided]** Wounded soldiers **bleed**: they lose HP at the start of each of their turns until someone treats the wound. Treatment in a fight stops the bleeding but never restores the soldier completely (§5.5).
- **[Decided]** Bleeding is shown on the soldier's **health bar** and on their **portrait icon**, so it is visible without opening a menu.
- **[Decided]** A soldier at 0 HP is **downed**, not killed (§5.3). A downed soldier cannot act for the rest of the battle.
- **[Decided]** All randomness uses the seeded RNG in the game state (ADR-0003).

### 4.7 Line of sight & fog of war [Proposed]

- Every soldier has a sight radius. The player sees only what their soldiers see. Tiles that were seen earlier show the terrain but not the units on it.
- Walls and full cover block line of sight. Half cover does not.
- The AI follows the same rules: it does not see through fog. This matters for fairness and for multiplayer later.
- **[Proposed, M1]** Sight range = 6 + perception / 10 tiles, all around. Line of sight from tile centre to tile centre. The terrain is always visible (the sector map is known); only units are hidden. Each side remembers where it last saw each enemy. Details: [M1 milestone](../milestones/M1-vertical-slice.md#line-of-sight-and-fog-gdd-47).

- **Interrupted moves [Decided]:** a move stops on the tile where an opposing unit that the moving side did not see at the start of the move comes into view. This applies to both sides, soldiers and enemy AI (Q27). The unit keeps its remaining MP and AP and may act again.
  - **[Proposed]** Only the tiles actually walked are paid for (half MP rounded up for the walked part). The look direction is free after an interrupted move, as after any move. Downed units don't interrupt.
  - **[Proposed]** The path is planned with what the moving side knows (`viewFor`): hidden units don't steer it. If the next tile is taken by a unit the side still can't see, the move stops before that tile.

### 4.8 Victory and defeat in a sector [Proposed]

- **Win:** all enemies are eliminated or flee.
- **Lose:** all soldiers are downed or killed, or the player retreats. A soldier can only retreat from a map edge tile.
- **[Proposed, M1]** Built so far: won when every enemy is downed, lost when every soldier is downed. Fleeing and retreating come later.
- **Fleeing [Decided, Q36]:** a unit that reaches a map edge can leave the battle. A fled enemy counts as beaten: the player wins when no enemy is left standing on the map.
  - **[Proposed]** Leaving costs 1 MP and needs the unit to stand on an edge tile. The rules allow it for both sides; the player's retreat (the whole squad, with consequences in the campaign) still comes later, so the HUD has no button for it yet. A fled unit is gone from the map and from both sides' memory.

### 4.9 Enemy AI [Proposed]

Simple utility-based AI. It scores the options each turn: take cover, shoot, advance, flank, retreat when hurt.
The AI uses the same `Command`s as the player.
**[Proposed, M1]** Built so far: enemies guard until they spot a soldier, then move to tiles with a shot and cover, attack, reload and bandage. They only use what their side sees or saw ([M1 milestone](../milestones/M1-vertical-slice.md#ai-gdd-49)).

**Enemy roles [Decided, Q34, Q35]:** enemies behave differently by role, so fights stop feeling the same.

- **Brutes (melee) charge and flank:** they rush in, prefer tiles beside or behind a soldier (more criticals, combat.md C5) and pick on the weakest or most wounded soldier.
- **Archers (ranged) keep their distance:** they fight from cover at their accurate range and fall back when a soldier comes close.
- **Wounded enemies retreat:** a badly hurt enemy falls back towards a map edge, bandages, and flees when it reaches the edge (§4.8, Q36). It still shoots back when it can. Chasing it is optional.
- **[Proposed]** The role follows the weapon (melee → brute, ranged → archer). "Badly hurt" = at most 1/3 of max HP (`balance.ts`). Archers avoid tiles within 2 tiles of a soldier. A unit can be set to **hold its ground** (never retreat), e.g. a cornered deserter.

---

## 5. Squad & progression

### 5.1 Squad [Decided: start with one soldier]

- The player starts with **one** soldier. See issue I-2 for risks.
- **[Decided]** At most **6 soldiers** take part in one battle. The player can own more and rotate them, e.g. while some recover.

### 5.1a Making soldiers unique [Decided: soldiers carry over; Proposed: more ideas later]

Soldiers carry over between campaign maps (§2.2), so the player becomes attached to them. More ways to make each soldier unique can come later.
Ideas to look at then **[Proposed]**:

- personality traits with small bonuses and drawbacks;
- scars or marks from serious injuries;
- a battle record: kills, battles survived, sectors taken;
- the player can rename soldiers and change how they look.

### 5.2 Growth [Decided: XP and levels 1–5, use-based attributes, one trait per level]

- **[Decided]** Soldiers earn **experience points (XP)**. Enough XP gives a **level up**. Levels go from **1 to 5**.
- **[Decided]** **Attributes grow through use**: shooting raises marksmanship, treating wounds raises medicine, and so on.
  - **[Proposed]** Only meaningful actions count (hits on enemies, real bleeding stopped, enemies spotted), with fewer gains at high values and a cap per battle (issue I-14).
- **[Decided]** Each level up gives **one trait**, chosen by the player from a few offered (e.g. 1 of 3). A level-1 soldier has **no trait**, so a level-5 veteran has 4 traits.
- **[Proposed]** XP comes from hits and kills, stopping bleeding, objectives and winning a battle.
- **[Proposed]** First traits: _Overwatch_ (§4.3.3), _Evasive_, _Tough_ (combat.md C1), _Steady hand_ (+10 % hit chance on aimed attacks), _Field medic_ (bandaging costs 1 AP less), _Pack mule_ (+50 % carry limit).
- **[Decided]** Level 5 is the cap for now. **Later [Idea]:** XP beyond the cap could improve traits a soldier already has.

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
- **[Decided]** In a fight, a soldier can **treat a wounded soldier** who is still standing. Treatment stops the bleeding and, with a medic kit, restores part of the HP, but never all of it (§5.5).
- **[Proposed]** Recovery time is based on the HP missing at the **end** of the battle, so a medic who heals during the fight also shortens recovery.
- **[Proposed]** Downed soldiers do not die, even if enemies attack them again (no permadeath, §5.3).
- **[Proposed]** If the squad loses the battle, its downed soldiers are still rescued; the cost is time, injuries and maybe lost equipment.
- See issue I-11 for the risk when the whole squad is downed.

### 5.4 Equipment [Proposed]

A small inventory: weapon, armor, 2 to 4 item slots.
**[Decided]** Every item has a **weight**. Strength sets the carry limit, and a load above the limit costs MP (§4.3.1).
Crates contain loot.

### 5.5 Medicine and medic supplies [Decided: Medicine is an attribute; treatment stops bleeding; Proposed: numbers]

- **[Decided]** **Medicine** is an attribute (1 to 100), like agility. Every soldier can treat wounds; Medicine sets how well and how fast.
- **[Decided]** A **bandage** is quick and **only stops the bleeding**. A **medic kit** takes longer, stops the bleeding and restores some HP. How fast both work depends on Medicine.
- **[Decided]** Treatment in a fight never restores a soldier completely. Full recovery happens after the fight (§5.3).
- **[Proposed]** First numbers to tune in playtests:
  | Tool      | AP cost                    | Effect                                                                                |
  | --------- | -------------------------- | ------------------------------------------------------------------------------------- |
  | Bandage   | 2, or 1 with Medicine ≥ 50 | Stops bleeding. No HP restored.                                                       |
  | Medic kit | 3, or 2 with Medicine ≥ 50 | Stops bleeding. Restores up to `(Medicine / 2) %` of the HP lost, at most 50 % of it. |
- **[Proposed]** XP and Medicine growth come only from **stopping real bleeding** and from HP actually restored. Bleeding only comes from enemy hits, so treatment can't be grinded (issue I-14).
- **[Proposed]** Bandages and kits are used up. A soldier carries a few, and they are refilled between battles in owned sectors (issue I-13).
- **[Proposed]** A soldier who treats themself pays 1 AP more.
- **[Proposed]** After a battle, the soldier with the highest Medicine shortens the squad's recovery time. Treating a **downed** soldier needs Medicine ≥ 40; otherwise only a healer location helps.

---

## 6. Controls & UX [Proposed]

- **Select / act:** tap a soldier to select them. Tap a tile to see the path and AP cost. Tap the same tile again to confirm. Desktop uses the same flow; hover adds a preview.
- **Camera:** pan by drag, zoom by pinch or wheel. Rotate the view in 90° steps, which shows units that walls hide.
  - [Decided] (Q37) A 90° turn (⟲ ⟳ buttons, Q/E keys) is animated (about 0.3 s), so the player keeps their bearings.
  - [Decided] (Q37) A two-finger twist (touch) or a right-button drag (mouse) turns the view freely; on release it settles on the nearest 90° step, so the grid stays tidy.
  - [Decided] (Q37) An **Overview** button (⤢) zooms out until the whole map fits on screen. Pressing it again returns to the previous view. Panning, zooming or turning ends the overview without jumping back.
- **Occlusion [Decided: see-through]:** walls and crates between the camera and a unit become see-through (Q28). **[Proposed]** This applies to every unit the player sees; roofs come with buildings later.
- **Selecting units [Decided]:** a tap on a unit's figure or health bar selects it, not only a tap on its floor tile. An **enemy bar** under the squad bar lists every enemy in sight; tapping one opens the attack panel for it, as a tap on the map does (Q28).
  - **[Proposed]** Each figure has an invisible hit area a bit larger than the body, so it stays easy to tap on a phone. When figures overlap, the one closest to the camera wins. An enemy's figure wins over the tapped floor tile; a soldier's figure counts only when the tile isn't a move target of the selected soldier, so a move to a tile behind her still works. The enemy bar shows the enemy's name and health, and is ordered by distance to the selected soldier.
- **UI:** HTML overlay with big touch targets (at least 44 px). Action bar at the bottom. MP and AP shown as two rows of pips.
- **Soldier status [Decided]:** each soldier's health bar and portrait icon show bleeding and other states (downed, overwatch).
- **Undo:** a move that revealed nothing new can be undone.
- **Saving [Decided]:** the game saves automatically at the **start of each player turn**. If the browser closes the tab, the player continues at the start of that turn. **[Proposed]** No manual saves in battles. The seeded RNG means repeating the same actions gives the same results.
- **Facing [Decided]:** units face a direction (needed for flank attacks, combat.md C5). The player can also **choose the direction a soldier looks at the end of a move**. **[Proposed]** Choosing it at the end of a move is free; turning on the spot later costs 1 MP.
  - **[Decided, Q33]** Facing only matters for attacks against the soldier (more criticals from the side or behind); it does not limit sight. The HUD button is called **Turn**, and pressing it says why facing matters. The threat preview marks an enemy that would attack **from the side or from behind**.
  - **[Proposed]** The threat badge adds "side" or "back" to the hit-chance label. For the move preview the soldier faces the way of the last step, as after the move.
- **Terrain explained [Decided, Q32]:** the game explains what tiles do in four ways: the **move preview** names rough ground when the path crosses it; a **tap on a tile** the soldier can't move to names that tile's effect in a short message; rough tiles carry **low bushes** so they read as hard going; a **"?" button** opens a short legend of tiles, highlights and markers.
  - **[Proposed]** Texts: "Rough ground: 2 MP per step", "Crate: half cover, can't walk there", "Wall: full cover, blocks sight, can't walk there".
- **Attack preview [Decided]:** labels (e.g. "likely") together with a **visual gauge** that shows the chance at a glance. **[Proposed]** A long press shows the exact numbers.
- **Threat preview [Decided]:** when a soldier is selected, a **red line** runs from every known enemy that could attack the soldier's tile **from where it stands** (ranged: line of sight and in range; melee: next to it) to the soldier, with a **badge over that enemy** that shows its hit-chance label and gauge colour, plus a shield icon if the soldier has cover against it (Q24, Q25). The **move preview** (first tap on a tile) shows the same threat for the destination tile, plus a **crosshair badge** over each enemy that the soldier could attack from there with its hit-chance label (Q26). Only enemies the squad sees now or saw before count; nothing hidden is revealed.
  - **[Proposed]** The enemy's chance is for its best attack in its next turn without moving: aimed (torso) if it can afford reloading plus an aimed attack, else a snap attack. It includes the soldier's cover and stance. Auto-duck (with the MP left after the move) counts only when a single enemy threatens the tile, because a soldier ducks only once per enemy turn; with several threats the preview shows the worse, standing chance.
  - **[Proposed]** An enemy the squad only remembers (last known position, not in sight now) gets a **dashed line and a "?" badge** when it has line of sight to the tile within the longest weapon range: its weapon and state are unknown, so no chance is shown.
  - **[Proposed]** The soldier's own chance at the destination is for the best attack it can still afford this turn (aimed if it has the AP, else snap), against enemies it sees now; an enemy that would only come into view after the move is not shown.

---

## 7. Art direction [Decided: low-poly 3D]

Low-poly 3D models seen through an orthographic camera at an isometric angle. The camera can rotate in 90° steps.
Prototypes use CC0 fantasy asset packs (glTF). The engine is three.js (ADR-0002).

## 8. Scope plan [Proposed]

1. **Milestone 0 — Tech spike:** an isometric grid rendered on a phone, tap-to-move with a path preview. **Done** — see [docs/milestones/M0-tech-spike.md](../milestones/M0-tech-spike.md).
2. **Milestone 1 — Vertical slice:** one tactical battle. 1 to 2 soldiers against 3 to 4 enemies. Move, shoot, cover, LOS, a basic AI, win and lose. **Built** — see [docs/milestones/M1-vertical-slice.md](../milestones/M1-vertical-slice.md).
3. **Milestone 2 — Strategic layer:** a map with 5 to 8 sectors, conquering them, recruiting one more soldier.
4. **Milestone 3 — Progression and economy.**
5. **Later:** multiplayer (hotseat first, then online).

## 9. Decision log

| Date       | Decision                                                                                                                                                                                         | Ref                   |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------- |
| 2026-12-03 | Initial design draft from the product owner's requirements                                                                                                                                       | —                     |
| 2026-12-03 | Setting: fantasy mercenaries; weapons may modernise over a long campaign                                                                                                                         | §1.4, Q11             |
| 2026-12-03 | Art style: low-poly 3D, so the engine is three.js                                                                                                                                                | §7, Q10, ADR-0002     |
| 2026-12-03 | No magic                                                                                                                                                                                         | §1.4, Q16             |
| 2026-12-03 | Weapon era unlocks by campaign map: first map uses the oldest weapons                                                                                                                            | §1.4, §2.2, Q15       |
| 2026-12-03 | Downed soldiers are out for the rest of the battle, need a medic (skill or map location); hits cost recovery time                                                                                | §5.3, Q17             |
| 2026-12-03 | Soldiers and stats carry over between maps; gear is replaced by the new era's                                                                                                                    | §2.2, Q18             |
| 2026-12-03 | Medic skill heals wounded (not downed) soldiers during a fight                                                                                                                                   | §5.3, §4.4            |
| 2026-12-03 | Medicine is an attribute; bandage vs medic kit, speed depends on Medicine                                                                                                                        | §4.5, §5.5, Q19       |
| 2026-12-03 | Some unused AP carry over; full AP model drafted for discussion                                                                                                                                  | §4.3                  |
| 2026-12-03 | Growth through XP and level ups; level-up mechanic still open                                                                                                                                    | §5.2, Q8              |
| 2026-12-03 | Separate movement points (agility) and action points (same for everyone); small numbers                                                                                                          | §4.3, A1              |
| 2026-12-03 | Overwatch is a learnable trait                                                                                                                                                                   | §4.3.3, A3            |
| 2026-12-03 | Wounds (even bandaged) and weight lower movement; items have weight                                                                                                                              | §4.3.1, §5.4, A4      |
| 2026-12-03 | At least 2 MP carry over                                                                                                                                                                         | §4.3.2, A5            |
| 2026-12-03 | Wounded soldiers bleed; treatment in a fight stops bleeding but never restores fully                                                                                                             | §4.6, §5.5            |
| 2026-12-03 | Leftover AP are discarded; only overwatch soldiers use them in the enemy turn                                                                                                                    | §4.3.2, Q7            |
| 2026-12-03 | No AP/MP conversion for now                                                                                                                                                                      | §4.3.1, Q20           |
| 2026-12-03 | Combat gets its own design discussion; no instant 0 HP from one hit                                                                                                                              | §4.6, combat.md       |
| 2026-12-03 | Bleeding shown on health bar and portrait icon                                                                                                                                                   | §4.6, §6, I-16        |
| 2026-12-03 | Combat factors decided: stances, small agility dodge, defensive traits, one damage value + armor piercing, head/torso/legs, % armor, flank/rear crits, no grazes, auto-duck, labels-only preview | combat.md C1–C9       |
| 2026-12-03 | Correction: one-hit downs are allowed; the goal is that starting soldiers survive about 3–4 early hits                                                                                           | combat.md C6          |
| 2026-12-03 | Sector types: towns (gold, hiring), hospitals (recovery), workshops (supplies), stronghold                                                                                                       | §3.2, Q2              |
| 2026-12-03 | Gold for wages and hiring; supplies only for items; wages per turn give time a cost                                                                                                              | §3.3, §3.4, Q2        |
| 2026-12-03 | No enemy counterattacks for now                                                                                                                                                                  | §3.5, Q3              |
| 2026-12-03 | Map won by capturing the stronghold; no hard loss                                                                                                                                                | §3.6, Q4              |
| 2026-12-03 | Up to 6 soldiers per battle                                                                                                                                                                      | §5.1, Q5              |
| 2026-12-03 | Levels 1–5, use-based attributes, one trait per level, no starting trait                                                                                                                         | §5.2, Q8b             |
| 2026-12-03 | Autosave at the start of each player turn                                                                                                                                                        | §6, Q12               |
| 2026-12-03 | Height levels later, not in Milestone 1                                                                                                                                                          | §4.1, Q13             |
| 2026-12-03 | Private hobby for now; website/PWA as target                                                                                                                                                     | §1.2, Q14             |
| 2026-12-03 | Facing, with a chosen direction at the end of a move                                                                                                                                             | §6, Q21               |
| 2026-12-03 | Attack preview: labels plus a visual gauge                                                                                                                                                       | §6, I-17              |
| 2026-12-03 | Wages start at hiring; soldiers can be dismissed to save gold                                                                                                                                    | §3.4, I-19            |
| 2026-12-03 | Milestone 0 built; implementation choices listed in docs/milestones/M0-tech-spike.md                                                                                                             | §8                    |
| 2026-12-03 | Weapons modernise in steps (steel → early gunpowder → flintlock → rifles)                                                                                                                        | §1.4, I-10            |
| 2026-12-03 | Strategic map is turn-based                                                                                                                                                                      | §3.3, Q1              |
| 2026-12-03 | 0 HP means downed, then injured (no permadeath)                                                                                                                                                  | §5.3, Q9              |
| 2026-12-04 | Milestone 1 built; proposed numbers for LOS, cover, attacks, bleeding, bandages and AI in docs/milestones/M1-vertical-slice.md                                                                   | §4, §8                |
| 2026-12-04 | Aimed attacks get a bigger hit bonus than snap attacks (+30 % proposed)                                                                                                                          | combat.md C1, Q22     |
| 2026-12-04 | A soldier who auto-ducked may stand up for free at the start of their next turn                                                                                                                  | combat.md C8, Q23     |
| 2026-12-16 | Threat preview: lines and chance badges from enemies that can attack a selected soldier; the move preview adds the destination's threat and own targets                                          | §6, Q24–Q26           |
| 2026-12-16 | A move stops when an enemy that wasn't in view comes into view, for both sides                                                                                                                   | §4.7, Q27, I-24       |
| 2026-12-16 | Easier selection: tap a unit's figure, an enemy bar, and see-through walls in front of units                                                                                                     | §6, Q28               |
| 2026-12-16 | Long shots fall off steeply (−10 %/tile past the effective range), skirmish maps are 22×22, squad sight stays                                                                                    | combat.md C1, Q29–Q31 |
| 2026-12-16 | Terrain explained (preview text, tile info, bushes, legend); Look becomes Turn with an explanation; threat badges mark side/back attacks                                                         | §6, Q32, Q33          |
| 2026-12-16 | Enemy roles: brutes charge and flank, archers keep distance, wounded enemies retreat and flee at the map edge                                                                                    | §4.8, §4.9, Q34–Q36   |
| 2026-12-16 | Camera: animated 90° turns, twist / right-drag turning that settles on 90° steps, Overview button                                                                                                | §6, Q37               |
