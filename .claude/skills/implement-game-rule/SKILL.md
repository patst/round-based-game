---
name: implement-game-rule
description: Implement or change a gameplay rule (movement, AP, combat, LOS, AI, sector logic) in the rules core. Use for any code change in src/core/ or src/ai/.
---

# Implement a game rule

1. **Find the spec.** Find the GDD section (`docs/design/game-design.md`) that describes the rule.
   - If the rule is missing or `[Open]`, stop and use the `update-game-design` skill or ask the user. Do not invent rules silently.
   - If it is `[Proposed]`, you may implement it, but say so in the summary.
2. **Respect ADR-0003:** a pure function in `src/core/`, no `Math.random` / DOM / time, state as plain data, and changes only through a `Command` (with `validate` and `apply`) that emits events.
3. **Test first:** write Vitest cases for the normal case, the edge cases (0 AP, out of range, blocked path) and the rejections. Use a fixed RNG seed.
4. Implement the rule. Put tunable numbers in the balance config, and put a `// GDD §x.y` comment on formulas.
5. Run the test, typecheck and lint commands listed in `AGENTS.md`.
6. If the rendering or UI needs to show the result, add or handle the matching `GameEvent`, and do not read the internals of `core` directly.
7. If you had to make a decision that the spec didn't cover, note it as `[Proposed]` in the GDD.
