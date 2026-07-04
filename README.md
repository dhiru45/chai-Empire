# Chai Tycoon

A business simulation RPG for Android: from one roadside chai cart to an international tea empire. TypeScript · Three.js (from M1) · Vite · PWA · Capacitor.

**Status:** M2 "The Tapri" — the 3D game is playable at `npm run dev`: a full business-day loop (plan → service → review) with a cost-based economy, 25 named customers with loyalty memory, weather, a morning newspaper, staff hiring, supplier deals, equipment upkeep, morning dilemma cards, 15 quests, 2 regulars' story arcs, and offline day simulation. The 2D prototype remains available from the menu.

## Documentation

| Doc | Contents |
|---|---|
| [docs/01-PROTOTYPE-AUDIT.md](docs/01-PROTOTYPE-AUDIT.md) | Audit of the 2D prototype — what's kept, what's replaced, bugs found |
| [docs/02-GAME-DESIGN.md](docs/02-GAME-DESIGN.md) | Game Design Document — pillars, day loop, RPG systems, economy |
| [docs/03-TECHNICAL-DESIGN.md](docs/03-TECHNICAL-DESIGN.md) | Technical Design — sim/render split, determinism, saves, performance |
| [docs/04-ROADMAP.md](docs/04-ROADMAP.md) | Milestones M0 → launch → 2.0 |
| [docs/milestones/](docs/milestones/) | Per-milestone completion records |

## Layout

```
src/sim/        deterministic simulation core (no DOM, no wall clock, no Math.random)
src/content/    zod-validated game data & balance constants
src/render/     Three.js street scene (pure presentation, reads SceneModel)
src/app/        React shell: GameController (sim↔UI bridge), screens, UI store
src/platform/   saves (versioned + migrations), future: cloud/audio/analytics
src/legacy/     the 2D prototype, playable until the 3D slice reaches parity
server/         backend API (leaderboard, stats, cloud save)
tests/          Vitest suites incl. 200-day determinism runs
```

## Commands

```bash
npm run dev        # play (currently the legacy 2D game)
npm test           # run the simulation/save test suites
npm run lint       # eslint
npm run build      # type-check + production build
npm run api:dev    # backend API on :4000 (see endpoints below)
```

## Backend API

Endpoints: `GET /health`, `GET /api/game/bootstrap`, `GET|POST /api/leaderboard`, `GET|PUT /api/players/:id/stats`, `GET|PUT /api/players/:id/save`. Default port 4000 (`PORT` to override). Storage is JSON files under `server/data/` — scheduled for a hardened SQLite rewrite in M3 (see TDD §8).
