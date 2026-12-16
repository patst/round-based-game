# Open Questions & Design Issues

How this file works: each **question (Q)** waits for a decision. Each **issue (I)** is a risk found in the current design.
When a question is decided, write the answer into [game-design.md](game-design.md), mark it `[Decided]` there, and move the question to "Resolved" below with the date.

---

## Design issues (risks in the current design)

### I-1 — Agility as the only source of AP makes it the strongest stat _(mostly resolved)_

Mostly resolved 2026-12-03: movement and actions now have separate budgets (GDD §4.3), and agility only drives movement. Watch in playtests whether mobility alone is still too strong.
Each AP buys extra moves _and_ extra shots, so a stat that drives AP drives everything else too.
Jagged Alliance 2 had this problem, and the community considered its agility/dexterity stats overpowered.
**Suggestion:** AP = a large base value plus a _small_ agility bonus (GDD §4.3). Give agility other jobs too (dodge, sneaking), and make the other stats strong in their own areas.
An alternative is for agility to lower the AP _cost_ of movement only.

### I-2 — One starting soldier is a single point of failure, and the start is shallow

- If the only soldier dies, the run is over. If the soldier is badly wounded, the game stalls.
- With one unit there are no tactics such as flanking, overwatch or covering a squad mate. The early game may feel thin.
- One unit fighting several AI units with IGOUGO turns can turn into one-shot luck.

**Suggestions (pick or combine):**

- the first sectors are small, with 1 to 2 weak enemies;
- a second soldier joins after the first or second sector, as a story beat;
- soldiers at 0 HP are downed, not dead (GDD §4.6), and a lost battle means retreat and recovery, not game over;
- temporary allies (militia) in some sectors.

### I-3 — Side-based turns favour whoever shoots first

With IGOUGO turns, a side can move everyone and focus fire before the other side reacts. Combined with fog of war, the side that spots first often wins.
**Suggestions:** overwatch or reaction fire (Q6), cover that makes a real difference, and enemies that start in non-alert patrols.

### I-4 — The strategic layer has no loop yet _(resolved 2026-12-03: towns, hospitals, workshops, wages, stronghold; GDD §3)_

"Take over sectors" is a goal, not a loop. If capturing a sector gives nothing and costs nothing, the map is only a level-select screen.
The game needs to decide: **why** take a sector (resources, recruits, gear, access)? **What pushes back** (counterattacks, a timer, a rising enemy force)? **What do I spend things on?**
Questions Q1 to Q4 address this.

### I-5 — Isometric view on small touch screens

- Tiles are small on phones, so tapping the wrong one is easy. → Tap once to preview and again to confirm, zoom, and allow a tolerance on hit tests.
- Walls and buildings hide units. → Rotate the camera, make walls see-through or cut them away. This is much easier in 3D with an orthographic camera than with 2D sprites. It affects ADR-0002.
- There is no hover on touch screens, so all hover-only information needs a tap equivalent.

### I-6 — Randomness feels unfair

Players who miss a "90 %" shot feel cheated (the XCOM effect).
**Suggestions:** show the hit chance honestly, guarantee a little damage when a shot grazes, or use a light "bad luck protection" mechanic. All randomness must use the seeded RNG so a game can be replayed to find bugs.

### I-7 — Multiplayer later needs decisions now

Retrofitting multiplayer is expensive unless the following are true from day one:
the state is serializable, the rules are deterministic with a seeded RNG, every change is a command, and the rules are separate from the rendering.
Hidden information (fog of war) means an online version later needs an authoritative server that sends each player only their view.
→ ADR-0003. IGOUGO turns are well suited to hotseat and asynchronous play ("play by mail").

### I-8 — Scope

The design combines a strategic map, tactical combat, RPG stats, an inventory, an economy and an AI. That is a lot for one project.
**Suggestion:** the milestone plan in GDD §8 builds one fun tactical battle before the strategic map exists.

### I-9 — Terminology

The requirements say "isomorphic". The intended term is **isometric** (a 2.5D view from above at an angle).
In practice games use a "dimetric" 2:1 projection, which looks isometric but has cleaner pixel art. This detail only matters for 2D sprites.

### I-10 — Weapons that modernise over the campaign

The setting starts as fantasy, and weapons may move towards modern firearms over a long campaign (GDD §1.4). Risks:

- **Art and tone.** Medieval fantasy models and modern guns can look inconsistent. → Move in steps that fit the setting (crossbows → arquebus/flintlock → rifles), instead of jumping to modern guns. **[Decided 2026-12-03: steps, see GDD §1.4.]** Choose asset packs that cover several eras, or keep a stylised art style that holds them together.
- **Balance.** If new weapons are strictly better, old weapons and the soldiers trained in them lose their value. → Each weapon class keeps a role: bows are quiet and fast to reload, firearms are loud and slow but strong.
- **Stats.** Marksmanship must apply to bows and to firearms, so that a soldier's growth carries over between eras. This is already the case in GDD §4.5.
- **Scope.** Every era multiplies the weapons, models and animations. → Fantasy only until Milestone 3. Gunpowder comes later, if at all.

### I-11 — Recovery time can stall the game when the squad is small _(mostly resolved 2026-12-03: no counterattacks; the starting soldier never leaves; hospitals speed up recovery)_

If the only soldier is downed, or the whole squad is, and recovery takes several strategic turns, the player can only wait. If the enemy counterattacks meanwhile (Q3), they lose sectors without being able to react.
**Suggestions:** recovery is short in the early game, the first sectors include a healer location, the player can hire a temporary mercenary while the squad recovers, and the enemy does not counterattack in the first strategic turns of a map.

### I-12 — Medic as a skill needs a skill system _(resolved)_

Resolved 2026-12-03: Medicine is an attribute that every soldier has (GDD §4.5). A lone soldier can treat themself, and no separate skill system is needed.

### I-13 — Healing during a fight can remove the tension

If a medic can heal again and again, the player can outlast any enemy, and getting hit no longer matters. That works against the decision that getting hit has a cost.
**Suggestion:** limited bandages per battle (GDD §5.5), a high AP cost (4), and healing that restores only part of the HP.

### I-14 — Use-based growth can be gamed, and agility snowballs

- **Grinding:** if every action raises an attribute, players bandage scratches again and again or shoot at walls to train.
  → Count only actions that matter: hits on enemies, HP actually healed, enemies spotted. Give fewer points at high values, and cap the gain per battle.
- **Snowball:** agility gives more AP, more AP means more actions, and more actions mean faster growth. Strong soldiers get stronger faster.
  → Growth depends on _successful, relevant_ actions, not on the number of actions.
- **Option (a) has its own risk:** with free points, players put everything into the strongest stat (issue I-1).
- **More attributes thin out growth.** Every new attribute (like Medicine) spreads growth over more stats. Keep the attribute list short.

### I-15 — Overwatch as a trait leaves early soldiers without reactions _(resolved 2026-12-03: auto-duck for everyone, and early enemies lack overwatch too; combat.md C8)_

Without the trait, a soldier can't react during the enemy turn. Early in the game, when the squad is one or two untrained soldiers, the "whoever shoots first wins" problem (I-3) is at its worst.
**Suggestions:** overwatch is one of the first traits a soldier can pick (level 2). Or every soldier gets a weak basic reaction (e.g. −20 % hit chance), and the trait makes it strong. Early enemies don't have the trait either.

### I-16 — Bleeding adds bookkeeping _(resolved 2026-12-03: shown on the health bar and portrait icon, GDD §4.6)_

Bleeding adds a status per soldier, damage at the start of each turn and an extra decision. That is good for tension, but the UI must make it obvious on a small screen.
**Suggestion:** a clear bleeding icon on the soldier and in their portrait, plus a preview of "HP lost at the start of the next turn".

### I-17 — A labels-only preview conflicts with "no hidden rules" _(resolved 2026-12-03: labels plus a visual gauge; long press for numbers proposed)_

Design pillar 4 says hit chances and threats are always visible. With labels only ("likely"), players can't tell 61 % from 84 %, and can't see exactly how much a flank or a body part changes the odds. Hidden numbers also make the RNG feel less fair when a "likely" attack misses twice (I-6).
**Suggestions:** keep labels as the default, and show exact numbers on a long press or in a setting. Or reword pillar 4 to "readable at a glance" without promising exact numbers.

### I-18 — Flanking needs facing rules _(resolved 2026-12-03: facing decided, direction can be chosen at the end of a move)_

Flank and rear bonuses (combat.md C5) need every unit to face a direction. That raises new questions (Q21): when does a unit turn, does turning cost MP, and how is facing shown in the isometric view on a phone?

### I-19 — Wages without a hard loss _(resolved 2026-12-03: wages start at hiring, soldiers can be dismissed; proposed: the leader costs no wages and can't be dismissed, GDD §3.4)_

Wages give time a cost, but there is no hard loss. If gold runs out, the player must never get stuck with nobody to fight.
**Suggestion (GDD §3.4):** unpaid hired soldiers stop fighting and then leave, but the starting soldier always stays, and the first sector is a town with income.

### I-20 — Paying real money for supplies later

Selling supplies for real money makes the game pay-to-win: supplies buy weapons and armor. This matters a lot once multiplayer exists, and it pushes the economy design towards scarcity, which makes the game less fun.
**Suggestion:** if money is ever involved, sell only cosmetics (soldier looks, banners) or the full game. Keep the decision away from the economy design until then.

### I-21 — Little strategic pressure

With no counterattacks, no loss and no turn limit, the strategic layer is mostly a free choice of the next fight. Wages are the only pressure. That is fine for a relaxed hobby game, but the map may feel static.
**Suggestion:** enemy garrisons get slowly stronger (GDD §3.5), and counterattacks come back as an option in a later milestone.

### I-22 — Two snap shots beat one aimed shot _(partly resolved 2026-12-04: aimed shots get a bigger hit bonus, Q22)_

With 4 AP, a bow can fire two snap shots (2 AP each) or one aimed shot (3 AP, +15 %). Two snaps at 55 % give about 1.1 expected hits; one aimed shot gives 0.7. Aiming is only worth it for a head or leg shot, so the decision is less interesting than intended (pillar 1).
**Decision (Q22):** aimed shots get a bigger hit bonus: +30 % instead of +15 % [Proposed number].
**Remaining risk:** on open ground two snap shots still give slightly more expected damage (2 × 55 % ≈ 1.1 hits vs 85 % for one aimed shot). Aiming now wins against targets in cover (2 × 35 % vs 65 %) and makes head and leg shots worth it. Check in a playtest whether that is enough; if not, the second shot in a turn could get −15 %.

### I-23 — Guarding enemies make battles slow _(found in M1)_

Enemies hold their position until they see a soldier (fair fog, GDD §4.7). Together with low hit chances against cover, an AI-vs-AI simulation of the skirmish takes about 25–30 rounds, which is longer than the 10–20 minutes of pillar 3.
**Suggestion:** enemies hear attacks nearby and share alerts; some enemies patrol. Tune hit chances after the first playtest.

### I-24 — Hidden enemies block movement _(found in M1; resolved 2026-12-16: interrupted moves, GDD §4.7, Q27)_

A move through a tile with an enemy the player can't see is rejected, which reveals that something is there.
**Suggestion:** a move stops when an enemy comes into view (an "interrupt"), as in most tactics games. Planned after M1.

---

## Open questions

_No open questions right now. Every gameplay rule marked [Proposed] in the GDD still waits for a final check in playtests._

---

## Resolved

| #   | Question                                                                             | Answer                                                                                                                   | Date       |
| --- | ------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------ | ---------- |
| Q34 | Combat feels samey. Which direction first?                                           | Varied, smarter enemies                                                                                                  | 2026-12-16 |
| Q35 | Which enemy behaviours first?                                                        | Brutes charge and flank, archers keep distance, wounded enemies retreat                                                  | 2026-12-16 |
| Q36 | What happens when a retreating enemy reaches the map edge?                           | It flees and counts as beaten                                                                                            | 2026-12-16 |
| Q37 | How does the camera turn, and how does the player see the whole battlefield?         | Animated 90° turns, twist/right-drag that settles on 90° steps, Overview button                                          | 2026-12-16 |
| Q32 | Rough ground costs 2 MP per step, but nothing explains it. How is it made clear?     | Text in the move preview, tile info on tap, bushes on rough tiles, and a "?" legend                                      | 2026-12-16 |
| Q33 | Facing only changes criticals, so "Look" feels useless. What changes?                | Keep the rule; rename to "Turn", explain it, and mark side/back attacks in the threat badges                             | 2026-12-16 |
| Q29 | Long shots are too easy. What is the main fix?                                       | A steeper range falloff plus bigger maps                                                                                 | 2026-12-16 |
| Q30 | How big is the skirmish map?                                                         | 22×22 (was 18×18)                                                                                                        | 2026-12-16 |
| Q31 | Must the shooter see the target themselves?                                          | No: squad sight stays                                                                                                    | 2026-12-16 |
| Q28 | How can enemies behind obstacles be selected more easily?                            | Tap the figure (not only the tile), an enemy bar in the HUD, and see-through walls/crates in front of units              | 2026-12-16 |
| Q27 | Do interrupted moves (stop when an enemy comes into view) apply to the enemy AI too? | Yes, both sides                                                                                                          | 2026-12-16 |
| Q24 | Threat preview: which enemies count as "can hit"?                                    | Known enemies that could attack the tile from where they stand (no movement)                                             | 2026-12-16 |
| Q25 | How is the threat shown?                                                             | Red lines from those enemies plus a badge with the hit-chance label and a cover shield                                   | 2026-12-16 |
| Q26 | What does the move preview show?                                                     | The threat at the destination plus the soldier's own targets from there                                                  | 2026-12-16 |
| Q2  | What resources exist?                                                                | Gold (towns: wages, hiring), supplies (workshops: items only); hospitals speed up recovery                               | 2026-12-03 |
| Q3  | Does the enemy counterattack?                                                        | No, not for now                                                                                                          | 2026-12-03 |
| Q4  | What wins or loses the campaign?                                                     | Capture the stronghold to win a map; no hard loss                                                                        | 2026-12-03 |
| Q5  | Maximum squad size in one battle?                                                    | 6                                                                                                                        | 2026-12-03 |
| Q8b | What does a level up give?                                                           | One trait per level (levels 1–5, no starting trait); attributes grow through use                                         | 2026-12-03 |
| Q12 | Saving                                                                               | Autosave at the start of each player turn                                                                                | 2026-12-03 |
| Q13 | Height levels?                                                                       | Later, not in Milestone 1                                                                                                | 2026-12-03 |
| Q22 | How do aimed shots compare with two snap shots?                                      | Aimed shots get a bigger hit bonus (+30 % instead of +15 %, number proposed)                                             | 2026-12-04 |
| Q23 | Does auto-duck cost more than 1 MP?                                                  | No: a soldier who auto-ducked may stand up for free at the start of their next turn                                      | 2026-12-04 |
| Q14 | Distribution                                                                         | Private hobby for now; website/PWA                                                                                       | 2026-12-03 |
| Q21 | Facing                                                                               | Draft accepted, plus choosing the direction at the end of a move                                                         | 2026-12-03 |
| Q1  | How does time pass on the sector map?                                                | Turn-based                                                                                                               | 2026-12-03 |
| Q9  | Permadeath?                                                                          | No: downed, then injured                                                                                                 | 2026-12-03 |
| Q10 | Art style                                                                            | Low-poly 3D, orthographic camera                                                                                         | 2026-12-03 |
| Q11 | Setting & tone                                                                       | Fantasy mercenaries; weapons may modernise over a long campaign (I-10)                                                   | 2026-12-03 |
| Q15 | What drives the move to newer weapons?                                               | Map progress: each campaign map has an era; the first map uses the oldest weapons                                        | 2026-12-03 |
| Q16 | Is there magic?                                                                      | No                                                                                                                       | 2026-12-03 |
| Q7  | What happens to leftover AP?                                                         | Discarded at the end of the turn. Only soldiers with the overwatch trait use them in the enemy turn                      | 2026-12-03 |
| Q20 | Can AP be converted into MP (dash)?                                                  | No, not for now                                                                                                          | 2026-12-03 |
| Q6  | Overwatch?                                                                           | Yes, as a trait a soldier can learn (risk: I-15)                                                                         | 2026-12-03 |
| Q19 | How does a soldier get the medic ability?                                            | Medicine is an attribute (1–100) like agility. It sets how fast and how well bandages and medic kits work                | 2026-12-03 |
| Q8  | How do soldiers grow?                                                                | Experience points that lead to level ups. What a level up gives → Q8b                                                    | 2026-12-03 |
| Q18 | What carries over from one campaign map to the next?                                 | Soldiers and their stats; gear is replaced by the new era's gear. More ways to make soldiers unique later                | 2026-12-03 |
| Q17 | Can a downed soldier die during the battle?                                          | Downed = out for the rest of the battle; needs a medic (soldier skill or map location); damage taken costs recovery time | 2026-12-03 |
