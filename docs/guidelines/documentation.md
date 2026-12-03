# Documentation Guidelines

## What goes where

| Kind of knowledge                              | Place                              |
| ---------------------------------------------- | ---------------------------------- |
| Gameplay rules, numbers, UX behaviour          | `docs/design/game-design.md` (GDD) |
| Undecided design questions, known design risks | `docs/design/open-questions.md`    |
| Technical decisions that are hard to reverse   | `docs/adr/NNNN-*.md`               |
| How the code is structured                     | `docs/architecture/overview.md`    |
| How to write code / docs                       | `docs/guidelines/`                 |
| Rules every agent must follow at all times     | `AGENTS.md` (keep it short)        |
| Repeated multi-step workflows                  | `.claude/skills/<name>/SKILL.md`   |

## Principles

- **Write each fact once.** Link to it instead of copying it. Copied text goes stale in one of the places.
- **Tag status** in the GDD: `[Decided]`, `[Proposed]` or `[Open]`. Only the product owner turns something into `[Decided]`.
- **Record the reason.** A decision without its reason gets reopened.
- **AGENTS.md test:** for every line, ask "Would an agent make a mistake if this line were missing?" If not, delete it.
- Write in English, in Markdown, and keep diagrams in text form (ASCII or Mermaid) so that agents can read and edit them.
