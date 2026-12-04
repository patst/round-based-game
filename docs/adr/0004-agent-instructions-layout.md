# ADR-0004: AGENTS.md as canonical agent instructions, with Claude skills

- **Status:** Accepted
- **Date:** 2026-12-03

## Context
Several coding agents may work on this repo. AGENTS.md is the open, cross-tool standard for repository instructions. Claude Code reads CLAUDE.md, which can import other files.
Long instruction files dilute attention, and research suggests they help most for non-obvious, project-specific rules.

## Decision
- `AGENTS.md` is the single canonical instruction file. It is short, holds only project-specific rules, and links to docs.
- `CLAUDE.md` imports it (`@AGENTS.md`) and adds only Claude-specific notes.
- Repeated workflows are written as skills in `.claude/skills/<name>/SKILL.md`. They load on demand, so they don't take up context all the time.
- Detailed knowledge lives in `docs/` (design, architecture, ADRs, guidelines). Instruction files link to it instead of copying it.
- Nested `AGENTS.md` files may be added to subfolders (e.g. `src/core/AGENTS.md`) once those folders exist and have local rules.

## Consequences
- There is one place to update. Other tools (Codex, Copilot, Cursor) get the same rules.
- Each skill needs a precise `description` so that agents load it at the right time.
