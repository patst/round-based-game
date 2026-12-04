---
name: implement-game-rule
description: Implement or change a gameplay rule (movement, AP/MP, combat, LOS, AI, sector logic) in the rules core. Use for any code change in src/core/ or src/ai/, including new commands and new GameEvents.
---

# Implement a game rule

1. **Find the spec.** Find the section in `docs/design/game-design.md` (or `docs/design/combat.md`) that describes the rule.
   - If the rule is missing or `[Open]`, stop and use the `update-game-design` skill or ask the user. Do not invent rules silently.
   - If it is `[Proposed]`, you may implement it, but say so in the summary.
2. **Read the local rules** in `src/core/AGENTS.md` (purity, RNG, immutability, commands).
3. **Numbers first:** add tunable values to `src/core/balance.ts`, each with a `// GDD §x.y` comment.
4. **Test first** (`docs/guidelines/testing.md`): write Vitest cases next to the code using `tests/helpers.ts` (`makeMap`, `makeUnit`, `makeState`). Cover the normal case, edge cases (0 MP/AP, map edge, blocked tile) and every rejection reason. Fixed seeds only.
5. **Implement:**
   - pure helpers in `src/core/rules/`;
   - new command: add the type to `Command` and a `GameEvent` in `src/core/commands/types.ts`, a handler in `src/core/commands/index.ts` (validate → `reject(...)` or build new state), and export new modules via `src/core/index.ts`;
   - randomness: `nextFloat`/`nextInt` with `state.rng`, store the returned RNG state.
6. **AI:** if enemies should use the rule, extend `src/ai/` (commands only) and its tests.
7. **View & HUD:** animate the new event in `src/render/gameView.ts` (`playEvents`), show it in `src/ui/hud.ts` (add `data-testid`), wire input in `src/app/controller.ts`. Add an e2e test if a new user flow appears.
8. **Check:** `npm run check` (lint, typecheck, unit, build, e2e). For visual changes, also use the `verify-in-browser` skill.
9. **Docs:** if you had to decide something the spec didn't cover, note it as `[Proposed]` in the GDD; update `docs/architecture/overview.md` if the structure changed, and the current milestone file in `docs/milestones/`.
