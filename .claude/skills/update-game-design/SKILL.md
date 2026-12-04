---
name: update-game-design
description: Record or change a gameplay design decision in docs/design/game-design.md and open-questions.md. Use when the user discusses or decides game mechanics, rules, numbers, balancing, UX or progression, or when a design question comes up during implementation.
---

# Update the game design

1. Read `docs/design/game-design.md` and `docs/design/open-questions.md`.
2. Classify the input:
   - **The user decided something** → write it into the matching GDD section and tag it `[Decided]`.
     If it answers a question `Qn`, move that question to "Resolved" in open-questions.md with the date and the answer.
     Add a row to the GDD decision log (§9).
   - **A suggestion that is not confirmed** → tag it `[Proposed]` in the GDD. Never mark your own idea `[Decided]`.
   - **An unanswered question** → add a new `Qn` to open-questions.md with options and a recommendation.
3. **Check for conflicts.** Does the change contradict another section, the pillars (§1.1) or an ADR? If so, add an issue (`I-n`) to open-questions.md and tell the user.
4. **Look critically** at mechanics: a dominant strategy, a stat that matters more than all others, a frustrating amount of randomness, touch usability, scope. Report the risks; do not hide them.
5. If code already implements the changed rule, list the affected files and ask whether to update them.
