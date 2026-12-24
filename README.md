# round-based-game (working title)

A turn-based, isometric squad-tactics game for the browser (mobile and desktop).
Conquer the sectors of a map, one tactical battle at a time, with a squad that grows from a single soldier.

**Status:** Milestone 1 (vertical slice) — one complete battle: 2 soldiers against 3 bandits with line of sight, fog of war, cover, ranged and melee attacks, bleeding and bandages, an enemy AI, victory and defeat. See [docs/milestones/M1-vertical-slice.md](docs/milestones/M1-vertical-slice.md) (and [M0](docs/milestones/M0-tech-spike.md)).

## Play it

**In the browser:** https://patst.github.io/round-based-game/ (latest `main`, phone or PC). Every pull request gets its own preview link in a PR comment.

**From a release (no setup):** download the zip from the latest GitHub release (`latest-main` or a `vX.Y.Z` tag), unpack it and run `start.sh` (Linux/macOS) or `start.bat` (Windows). Needs Node.js 20+.

**From source:**

```bash
npm install
npm run dev
```

Open the printed URL. On a phone in the same Wi-Fi, use the "Network" URL.

**Controls:** tap a soldier (or their portrait) to select · tap a tile to preview the path · tap it again to move · tap a visible enemy to open the attack panel (Snap/Aimed, body part, **Details** for exact numbers) · tap it again or press **Attack** · **Bandage**, **Reload** · drag to pan · pinch/wheel to zoom · ⟲ ⟳ (or Q/E) to rotate, or twist with two fingers / drag with the right mouse button · ⤢ (or M) for an overview of the whole map · **Turn** to face a direction (attacks from the side or behind crit more often) · **?** for a legend of tiles and markers · **Duck/Stand** · **End turn** (Enter).

Open `?scenario=duel` for a quick 1-vs-1.

## Develop

```bash
npm test        # unit tests
npm run e2e     # browser tests (desktop + phone)
npm run check   # everything CI runs
```

Details: [docs/development.md](docs/development.md) (run, test, release, deploy).

## Documentation

- Game design: [docs/design/game-design.md](docs/design/game-design.md), combat: [docs/design/combat.md](docs/design/combat.md)
- Open questions & design issues: [docs/design/open-questions.md](docs/design/open-questions.md)
- Architecture & ADRs: [docs/architecture/overview.md](docs/architecture/overview.md), [docs/adr/](docs/adr/)
- Guidelines: [docs/guidelines/](docs/guidelines/)
- Working with AI agents: [AGENTS.md](AGENTS.md)
