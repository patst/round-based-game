---
name: new-adr
description: Create a new Architecture Decision Record in docs/adr/. Use when a technical decision is hard to reverse (engine, libraries, data formats, networking, state model, build/deploy) or when an existing ADR needs to be superseded.
---

# Create an ADR

1. Read `docs/adr/README.md` to find the next free number and to check for an existing ADR on the same topic.
   If one exists and the decision changes, write a **new** ADR that supersedes it. Never rewrite an accepted ADR.
2. Copy `docs/adr/0000-template.md` to `docs/adr/NNNN-kebab-case-title.md`.
3. Fill in Context, Options (at least two, with honest pros and cons), Decision and Consequences. Keep it under about one page.
4. Set the status to **Proposed**, unless the user explicitly accepted the decision in this conversation.
5. If it supersedes an older ADR, change only the status line of the old ADR to `Superseded by ADR-NNNN`.
6. Add the row to the table in `docs/adr/README.md`.
7. If the decision changes a rule in `AGENTS.md` or `docs/architecture/overview.md`, update them in the same commit.
