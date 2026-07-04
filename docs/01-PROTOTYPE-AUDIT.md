# Chai Tycoon — Prototype Audit (Phase 1–4)

Audited: 2026-07-04 · Repo state: commit `98183e4` ("Server and APIs Implemented")

## 1. What exists

A **2D React arcade game** ("Chai Empire"), not yet a business simulation:

| Layer | Tech | Files |
|---|---|---|
| UI | React 19 + Tailwind 4 | `src/components/*` (12 components) |
| State | Zustand (whole game state in one store) | `src/store/gameStore.ts` |
| Simulation | Pure TS functions | `src/game/{gameLoop,economy,constants,types}.ts` |
| Persistence | localStorage + IndexedDB, newest-wins merge | `src/game/persistence.ts` |
| Audio | Howler wrapper | `src/audio/soundManager.ts` |
| Backend | Express 5, JSON-file storage | `server/index.js` |

**Gameplay:** orders spawn on a wall-clock timer; each order is a timed card (flavor + snacks). Player taps "serve" to convert stock into money. A kettle auto-brews stock. Money buys 13 upgrades (flat multipliers). 20 one-shot quests, 10 random events (one with a choice), a fake local leaderboard with rubber-banded bots, and an optional real global leaderboard.

**Content inventory:** 13 upgrades · 8 flavors · 5 snacks · 20 quests · 10 events · 4 seasons (cosmetic). Total content runtime: **~1–2 hours** to exhaust everything.

## 2. Strengths — carry these forward

1. **Simulation is already pure functions.** `tickGame`, `serveOrder`, `purchaseUpgrade` are `(state, inputs) → state` transforms with zero DOM/render coupling. This is exactly the seed of a deterministic sim core and the single most valuable architectural asset in the repo.
2. **Data-driven content.** `UPGRADES`, `FLAVORS`, `SNACKS`, `QUESTS`, `RANDOM_EVENTS` are declarative data with `unlock(ctx)` predicates. The instinct is right; we scale this into content packs.
3. **Derived quest progress.** `getQuestProgress` computes progress *from* state instead of incrementing counters — save-safe, retroactive, immune to missed-event bugs. Keep this pattern for the whole mission engine.
4. **Robust persistence.** Dual-write localStorage + IDB, newest-wins merge on load, defensive `hydrateState` that merges saves over fresh defaults. Extend (versioning, migrations, cloud) rather than rewrite.
5. **Events with decisions.** The health-inspector choice (pay fine vs. lose reputation) is the one moment the prototype asks the player to *decide*. That's the germ of the whole event/dilemma system.
6. **Backend contract.** `bootstrap / leaderboard / stats / save` endpoints are a sane MVP cloud shape. Storage and security need rework; the API surface is reusable.
7. **Theming.** Indian street-chai identity is strong and specific: adrak/masala/elaichi/kahwa, Parle-G, tapri names, India-vs-Pak match event, monsoon. Preserve all of it.

## 3. Weaknesses

### 3.1 Confirmed bugs

- **Day-counter runaway** (`gameLoop.ts:354`): `if (totalServed % 100 === 0) day++` runs *every 200 ms tick*, so once `totalServed` hits 100 the day advances 5×/second until the next serve. Days/seasons are effectively random.
- **State mutation inside the immutable flow** (`gameLoop.ts:344-349`): leaderboard rows are mutated in place (`row.score += …`) on objects React may already hold.
- **VIP reset on any serve** (`gameLoop.ts:377`): serving *any* order clears `nextVipMultiplier`, so a pending VIP bonus is silently lost if a normal customer is served first.
- **UI state inside the save file**: `screen` and `gamePanelTab` live in `GameState` and are persisted — imports/cloud saves carry UI navigation state.

### 3.2 Architecture debt

- **Wall-clock time is load-bearing.** `Date.now()` is stored in state (`nextCustomerAt`, `restockUntil`, `priceSurgeUntil`, `serveTimestamps`). Consequences: no determinism, no fast-forward/offline simulation, untestable, and trivially exploitable by changing the device clock. This is the #1 thing to replace.
- **No offline progression.** `hydrateState` clamps all timers to "now" — time away is simply discarded. For a mobile sim this is a retention killer.
- **Render-coupled tick.** `setInterval(200ms)` drives the sim on the UI thread; `GameScreen` subscribes to the *entire* store, so the whole tree re-renders 5×/sec. `tickGame` allocates ~10 spread-copied state objects per tick — GC pressure that will not survive a 60 fps Three.js scene on mid-range Android.
- **No save versioning.** `hydrateState` merges heuristically; the first breaking schema change orphans every existing save.
- **Zero tests.** No test runner, no CI test step.

### 3.3 Economy flaws

- **Money only flows in.** There are no ingredient costs, wages, rent, maintenance, or taxes. Revenue = profit. The only sinks are 13 finite upgrades (~₹7,000 total at `COST_MULT 1.6`) and a ₹30 fine. After ~1 hour the player has nothing to buy and income keeps climbing — the classic idle-game dead end the brief forbids.
- **Flat multiplier stack.** Payout = basePrice × quality × masala × elaichi × event × VIP. No trade-offs, no opportunity cost, no interaction between systems — every upgrade is strictly "number up."
- **Reputation is trivial.** +1.2/serve, −4/timeout, capped at 100. Maxed in minutes, then inert. It gates nothing except spawn rate.
- **Leaderboard is fake and cheatable.** Local bots are derived *from the player's own score* (rubber-band illusion); the global board accepts any client-posted score with no validation or auth.

### 3.4 Design flaws vs. the brief

- **It's a waiting-and-tapping game.** Core verb = tap "serve" before a timer expires. No planning, no people, no problems to solve.
- **Customers are anonymous timers.** No names, preferences, budgets, memory, or loyalty. No employees exist at all.
- **Events are modifiers, not situations.** 9 of 10 events are stat buffs/debuffs the player passively experiences.
- **No world.** No city, no day/night, no competitors as entities, no growth to witness.
- **Progression is a checklist.** 20 quests, then done. Level cap 99 with content ending at level 8.

### 3.5 Backend debt

- No auth/identity (playerId is client-chosen), no atomic writes (concurrent requests corrupt JSON files), unbounded leaderboard array, wide-open CORS, no server-side score validation.

## 4. Verdict & migration plan

The prototype answered "is chai-selling charming?" (yes) but was built as an arcade tapper. We keep:

| Keep | How |
|---|---|
| Pure-function sim pattern | Becomes the deterministic fixed-timestep sim core |
| Data-driven content defs | Becomes versioned content packs (`src/content/`) |
| Derived quest progress | Becomes the mission engine's evaluation model |
| Persistence layer | Extended with schema version + migration chain + cloud sync |
| Event-choice mechanic | Becomes the dilemma/event system (every event asks something) |
| Backend API shape | Re-implemented with auth, atomic storage, server validation |
| All theming/content names | Seed content for recipes, snacks, events |

We replace: wall-clock timing (→ sim-time), the tap-to-serve loop (→ day-cycle management loop), the flat-multiplier economy (→ cost/margin economy), anonymous orders (→ persistent customers), the render-coupled tick (→ sim/render separation), and the 2D DOM scene (→ Three.js low-poly scene).

Full designs: [02-GAME-DESIGN.md](02-GAME-DESIGN.md) · [03-TECHNICAL-DESIGN.md](03-TECHNICAL-DESIGN.md) · [04-ROADMAP.md](04-ROADMAP.md)
