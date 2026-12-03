# round-based-game (working title)

A turn-based, isometric squad-tactics game for the browser (mobile and desktop).
Conquer the sectors of a map, one tactical battle at a time, with a squad that grows from a single soldier.

**Status:** Milestone 0 (tech spike) — an isometric map with tap-to-move, camera controls and a simple enemy that walks towards you. See [docs/milestones/M0-tech-spike.md](docs/milestones/M0-tech-spike.md).

## Play it

**From a release (no setup):** download the zip from the latest GitHub release (`latest-main` or a `vX.Y.Z` tag), unpack it and run `start.sh` (Linux/macOS) or `start.bat` (Windows). Needs Node.js 20+.

**From source:**

```bash
npm install
npm run dev
```

Open the printed URL. On a phone in the same Wi-Fi, use the "Network" URL.

**Controls:** tap a soldier to select · tap a tile to preview the path · tap it again to move · drag to pan · pinch/wheel to zoom · ⟲ ⟳ (or Q/E) to rotate · **Look** to choose the look direction · **Duck/Stand** · **End turn** (Enter).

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
