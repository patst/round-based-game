# ADR-0001: Record architecture decisions

- **Status:** Accepted
- **Date:** 2026-12-03

## Context
Both humans and AI agents develop this project. Agents start every session without memory, so they can only respect a decision they can read in the repository.

## Decision
Significant decisions that are hard to reverse are recorded as ADRs in `docs/adr/`, using the lightweight Nygard format (`0000-template.md`).
ADRs are numbered in sequence and are never rewritten once accepted. A change of mind is a new ADR that supersedes the old one.
Gameplay decisions go into `docs/design/game-design.md`, not into ADRs.

## Consequences
- Agents get the "why" behind the code and do not reopen settled questions.
- Creating an ADR is a skill (`.claude/skills/new-adr`), so it stays cheap.
