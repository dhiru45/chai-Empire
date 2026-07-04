# Chai Tycoon — Technical Design Document (Phases 5 & 7)

Version 1.0 · 2026-07-04
Stack: TypeScript · Three.js · Vite · PWA · Capacitor · Target: 60 FPS on mid-range Android (Adreno 610-class), portrait.

## 1. Architecture overview

Strict three-layer split; layers communicate only through typed interfaces:

```
┌────────────────────────────────────────────────────┐
│ PRESENTATION   React (HUD/menus) + Three.js (world)│
│                reads: SimSnapshot, SimEvents       │
│                writes: Commands                    │
├────────────────────────────────────────────────────┤
│ SIMULATION     Deterministic core (pure TS, no DOM)│
│                fixed timestep, seeded RNG          │
│                worker-hostable                     │
├────────────────────────────────────────────────────┤
│ PLATFORM       Save/Cloud/Audio/Analytics/Capacitor│
└────────────────────────────────────────────────────┘
```

**Command → Sim → Event** is the only data flow. UI never mutates sim state; sim never touches rendering. This preserves and formalizes the prototype's best property (pure `tickGame`) while fixing its worst (wall-clock coupling, whole-store re-render).

## 2. Simulation core (`src/sim/`)

### 2.1 Time model
- **SimTime replaces Date.now() everywhere.** `world.time = { day, phase, minuteOfDay, tick }`. One business day = N sim-minutes; render layer maps sim-minutes to real seconds per pacing config (fast-forward = larger multiplier, offline = batch day simulation).
- **Fixed timestep**: `sim.advance(dtMs)` accumulates and steps at 250 ms sim ticks; rendering interpolates. Decision phases (morning/evening) don't tick — they wait for commands, so "thinking time" is free.
- **Determinism**: all randomness via seeded PCG32 streams (`rng.customers`, `rng.events`, …) keyed off `saveSeed + day`. Same save + same commands = same outcome (enables replay tests, anti-savescum, future multiplayer verification).

### 2.2 State organization
Not a full ECS — a **system/store** model suited to a sim with heterogeneous entities:

```ts
interface World {
  meta:   { schemaVersion, saveSeed, createdAt }
  time:   SimTime
  player: PlayerState          // skills, talents, XP, specialization
  company:{ cash, capital, brandValue, loans[], licenses[] }
  outlets: Outlet[]            // per-outlet: staff refs, equipment, inventory, reputation, menu
  people: { staff: Map<Id,Staff>, customers: Map<Id,Customer> }
  market: { suppliers, prices, competitors, neighborhoods }
  missions: MissionState       // derived-progress model (from prototype)
  eventLog: PendingDecision[]  // dilemmas awaiting player choice
}
```

Systems are pure modules with `(world, ctx) → void` (mutating a **transactional draft**, committed per tick): `TimeSystem, MarketSystem, CustomerSystem, ServiceSystem, StaffSystem, EquipmentSystem, FinanceSystem, EventSystem, MissionSystem, CompetitorSystem`. Order is explicit and documented. Mutation-in-draft (structural sharing via a single clone at tick boundary) replaces the prototype's per-substep spread copies — one allocation per tick, not ten.

### 2.3 Commands & events
```ts
type Command = { type: 'SetPrice', recipeId, price } | { type: 'Hire', candidateId }
             | { type: 'ResolveDecision', decisionId, choiceIndex } | … // ~40 total
type SimEvent = { type: 'CustomerServed', … } | { type: 'DayEnded', pnl } | …
```
Commands are validated (`canApply(world, cmd)`) then queued for the next tick. SimEvents stream to presentation (VFX, sounds, toasts) and to analytics. Both are serializable — the replay/test/multiplayer substrate.

### 2.4 Snapshots for UI
`selectSnapshot(world, viewId)` produces small immutable view models (HUD, ledger, staff panel). React subscribes via Zustand *UI store* holding only snapshots + UI state (screen, tabs — no longer inside the save, fixing that prototype bug). Three.js reads a `SceneModel` diff (spawn/despawn/move/emote intents) each frame.

## 3. Rendering (`src/render/`)

- **Scene management**: `SceneDirector` owns one active `WorldScene` (street/café/city map) + overlay scenes; async load with asset streaming per tier.
- **Budget** (mid-range Android): ≤ 120 draw calls, ≤ 150 k triangles, ≤ 60 MB textures in scene, no per-frame allocations in the render loop.
- **Techniques**: `InstancedMesh` for customers/props (one material atlas, vertex-color low-poly style — near-zero texture memory); object pools for customers, particles, floating text; LOD via distance-swapped instance groups; baked-vertex-AO; one directional light + hemisphere, no realtime shadows below "high" setting (blob shadows default); `powerPreference: 'high-performance'`, capped pixel ratio ≤ 2.
- **Characters**: shared skinned base mesh, palette-swap + prop attachments for variety; max ~20 animated sims on screen, others as instanced statics.
- **Frame loop**: rAF drives render; sim advances by accumulated time (sim tick ≠ frame rate). Sim moves to a **Web Worker** when profiling demands it (interface already message-shaped via Commands/Events).

## 4. Content pipeline (`src/content/`)

All game data as typed TS/JSON modules validated at build time (zod schemas): `recipes/ ingredients/ equipment/ staff-names+traits/ customers/ events/ missions/ talents/ suppliers/ competitors/ balance/ localization/`. Rules:
- No system hardcodes content IDs; content references content by ID with build-time referential-integrity check.
- `balance/` holds every tunable constant (the prototype's `constants.ts`, industrialized) — hot-reloadable in dev.
- Localization: all strings through `t(key, params)` from day one; `en` + `hi` string tables; Indian number formatting (₹1.2 L) in one formatter.

## 5. Persistence (`src/platform/save/`)

Extends the prototype's proven dual-write (localStorage index + IndexedDB payload):
- **Versioned schema**: `meta.schemaVersion`; ordered migration chain `migrations/v1→v2→…` run on load; unknown-future-version saves are refused with export offer, never silently merged (fixes prototype's heuristic hydrate).
- **Save slots + autosave**: autosave at evening review & app-pause (Capacitor lifecycle); 3 rolling autosave generations against corruption.
- **Cloud sync**: reuse server API shape (`PUT /players/:id/save`) with real auth (see §8); conflict = newest-day-wins with user prompt on divergence; offline-first queue.
- **Export/import** retained (power-user JSON), validated through the same migration chain.

## 6. Scale & performance of the sim

- Customer roster per neighborhood is bounded (~120 full sims); beyond the active outlet's neighborhood, customers aggregate into statistical cohorts (loyalty histogram) that rehydrate to individuals when the player visits — O(outlets) daily cost, not O(customers).
- Non-active outlets simulate at day granularity (one P&L roll informed by manager stats), not tick granularity.
- Offline: replay `simulateDay(world, plan)` per elapsed day (capped 8) — same code path as fast-forward, so offline can't diverge from online math.

## 7. Platform services

- **AudioManager**: keep Howler wrapper; add music ducking, event-driven SFX map from SimEvents, audio sprite sheet to cut requests.
- **Analytics**: local event buffer → batched POST; every SimEvent taggable; opt-out honored.
- **PWA/Capacitor**: Vite PWA plugin (offline shell, versioned asset cache); Capacitor for Play Store build, back-button handling, haptics, app lifecycle saves.

## 8. Backend v2 (`server/`)

Same endpoint surface, hardened: device-keypair identity (anonymous, no PII) with signed requests; SQLite (better-sqlite3) instead of JSON files (atomic, indexed); leaderboard entries validated for plausibility (profit/day vs. tier envelope) and rate-limited; CORS restricted; score = server-computed from submitted save summary, never client-asserted.

## 9. Multiplayer/live-ops readiness (build nothing, block nothing)

Determinism + command log = verifiable saves; content packs = server-pushable seasonal content; leagues = async score windows on existing leaderboard tables. No realtime netcode planned.

## 10. Testing & quality gates

- **Vitest** unit tests: every system, every formula in `balance/` (golden-value tests), migration chain (fixture saves per version).
- **Simulation tests**: seeded 200-day auto-play bots (greedy/balanced/idle strategies) assert economy invariants — no bankruptcy-by-design before Day 3, no runaway compounding (profit/day growth within envelope), all tiers reachable. This is how we catch the "day-counter runaway" class of bug automatically.
- **Determinism test**: same seed+commands twice → deep-equal worlds.
- **Perf CI**: headless sim benchmark (ticks/sec floor); manual device matrix for render (low/mid/high presets).
- Every milestone: `tsc --noEmit`, ESLint, tests green, playable build.

## 11. Repository layout (target)

```
src/
  sim/        core/ systems/ commands/ events/ selectors/
  content/    (see §4)
  render/     scenes/ actors/ pools/ vfx/
  ui/         screens/ hud/ panels/ components/
  platform/   save/ cloud/ audio/ analytics/ capacitor/
  app/        bootstrap, router, di
server/       v2 API
docs/         this documentation, updated per milestone
tests/        sim/ balance/ migrations/
```

Prototype code is retired **incrementally**: the 2D game remains runnable (`src/legacy/`) until the vertical slice reaches feature parity on the core loop, then is removed in one commit. Persistence utilities, content data, and the Howler wrapper migrate directly with attribution in commit messages.
