# AGENTS.md

Instructions for AI coding agents (Claude Code, Codex, Copilot, …) working in this repository.
Humans: see [README.md](README.md). Keep this file short — link to docs instead of copying them.

## What this project is

A turn-based tactical game with an isometric view that runs in the browser on phones and desktops.
The player conquers the sectors of a map with a small squad of soldiers.
Multiplayer is planned for later, and that affects the architecture today (see ADR-0003).

## Where things live

| Topic | Location |
|---|---|
| Game design (source of truth for rules) | [docs/design/game-design.md](docs/design/game-design.md), combat details in [docs/design/combat.md](docs/design/combat.md) |
| Open design questions & known issues | [docs/design/open-questions.md](docs/design/open-questions.md) |
| Architecture overview | [docs/architecture/overview.md](docs/architecture/overview.md) |
| Architecture Decision Records | [docs/adr/](docs/adr/) |
| Coding guidelines | [docs/guidelines/coding.md](docs/guidelines/coding.md) |
| Documentation guidelines | [docs/guidelines/documentation.md](docs/guidelines/documentation.md) |

## Rules that are not obvious from the code

1. **The rules core stays pure.** `src/core/` holds the game rules and imports nothing from the renderer, DOM, network or `Math.random`.
   All randomness goes through the seeded RNG in the game state. This keeps the game deterministic, testable, replayable and ready for multiplayer (ADR-0003).
2. **The state changes only through commands.** Every player or AI action is a serializable `Command`, which is validated and then applied by a reducer-style function, and which emits `GameEvent`s.
   The renderer only reads state and plays back events, and never changes state.
3. **Design before code.** A gameplay change that is not described in `docs/design/game-design.md` first goes into the design doc (skill: `update-game-design`).
   Rule numbers and formulas in code reference the design section (e.g. `// GDD §4.2`).
4. **A decision that is hard to reverse gets an ADR** (skill: `new-adr`). Do not edit an accepted ADR. Supersede it with a new one.
5. **Mobile is a first-class target.** Every interaction must work with touch alone, without hover or right-click.

## Workflow

- Before you implement a game rule, read the matching GDD section. Use the `implement-game-rule` skill.
- When a design question is undecided, do not guess. Add it to `docs/design/open-questions.md` and ask the user.
- Keep the docs in the same commit as the code change they describe.

## Commands

_No code scaffolded yet. Once the project is scaffolded (three.js + Vite + TypeScript, ADR-0002), list `install`, `dev`, `test`, `lint`, `typecheck` here._
