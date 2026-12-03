# Open Questions & Design Issues

How this file works: each **question (Q)** waits for a decision. Each **issue (I)** is a risk found in the current design.
When a question is decided, write the answer into [game-design.md](game-design.md), mark it `[Decided]` there, and move the question to "Resolved" below with the date.

---

## Design issues (risks in the current design)

### I-1 — Agility as the only source of AP makes it the strongest stat
Each AP buys extra moves *and* extra shots, so a stat that drives AP drives everything else too.
Jagged Alliance 2 had this problem, and the community considered its agility/dexterity stats overpowered.
**Suggestion:** AP = a large base value plus a *small* agility bonus (GDD §4.3). Give agility other jobs too (dodge, sneaking), and make the other stats strong in their own areas.
An alternative is for agility to lower the AP *cost* of movement only.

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

### I-4 — The strategic layer has no loop yet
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

---

## Open questions

| # | Question | Options / my suggestion |
|---|---|---|
| Q1 | How does time pass on the sector map? | (a) Turn-based: each strategic turn, the enemy moves, and the player attacks one sector. (b) Real-time with pause, like JA2. **Suggestion: (a)**, because it is simpler, works on phones, and fits async multiplayer. |
| Q2 | What resources exist? | Suggestion: one currency (money/supplies) plus recruits as a separate limit. Sectors produce income. |
| Q3 | Does the enemy counterattack? | Suggestion: yes, in a limited way. Sectors that border enemy sectors can be attacked, and the player either defends with a tactical battle or resolves it automatically. |
| Q4 | What wins or loses the campaign? | e.g. capture the enemy HQ sector, or all sectors / lose all soldiers and money. |
| Q5 | Maximum squad size in one battle? | Suggestion: 6. More units mean longer turns, which works against short phone sessions. |
| Q6 | Overwatch or reaction fire? | Suggestion: yes, as a simple overwatch: spend your remaining AP to shoot at the first enemy that moves in view. |
| Q7 | Unused AP | (a) Lost. (b) Up to 2 AP carry over to the next turn. **Suggestion: (b)**, because it rewards waiting. |
| Q8 | How do soldiers grow? | (a) XP and levels with stat points. (b) Use-based: shooting raises marksmanship. |
| Q9 | Permadeath? | (a) Permadeath. (b) Downed soldiers survive with a temporary injury. (c) A difficulty setting. |
| Q10 | Art style | (a) Low-poly 3D, ortho camera. (b) 2D isometric pixel art or hand-drawn sprites. Depends on which free asset packs you want, and on ADR-0002. |
| Q11 | Setting & tone? | Modern military? Post-apocalyptic? Sci-fi? Fantasy mercenaries? This affects art, weapons and names. |
| Q12 | Battle length & save points | Can the player save mid-battle? Suggestion: autosave each turn, because mobile browsers kill background tabs. |
| Q13 | Height levels in tactical maps? | Rooftops and hills give a height bonus but complicate pathing, line of sight and rendering. Suggestion: not in Milestone 1. |
| Q14 | Monetization or distribution? | Hobby or open source, itch.io, PWA, app stores via a wrapper? This affects later requirements (PWA, offline). |

---

## Resolved
_(none yet)_
