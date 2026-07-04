# Chai Tycoon — Implementation Roadmap (Phase 8)

Every milestone: compiles (`tsc`), lints, tests green, **playable**, docs updated. No placeholder systems — a system ships complete at its milestone's scope or waits.

## M0 — Foundation (engineering only, still playable via legacy game)
Sim core skeleton: World, SimTime, seeded RNG, command/event bus, fixed-timestep runner. Save v2 (versioned, migration chain, migrates legacy prototype saves). Vitest + determinism test + CI. Content pipeline with zod validation. Legacy 2D game moved to `src/legacy/`, still the default screen.
**Exit test**: 200-day headless sim runs deterministically; a real prototype save loads through migration.

## M1 — Version 0.1 "First Cart" (core loop in 3D)
Three.js street scene: cart, road, day/night lighting, 8 pooled low-poly customers. Full day cycle (plan → service → review) for Tier 0: 4 recipes, 3 ingredients with real costs, manual pricing, daily P&L ledger, newspaper v1 (weather + prices only). Named customers with memory/loyalty (roster of 25). Portrait HUD, pinch-zoom camera.
**Exit test**: a new player reaches Day 5 profitably making ≥ 3 real decisions/day; 60 FPS on reference device; economy bots stay within margin envelope.

## M2 — Vertical Slice "The Tapri" (proves the fantasy)
Tier 0→1 transition with visible stall transformation. First hire: staff with traits/stats/mood, one decision card system (10 dilemmas), suppliers v1 with negotiation, equipment condition + one breakdown event, quests v1 (derived-progress engine, 15 missions), 2 regulars' story arcs, audio pass, offline day simulation.
**Exit target**: 2-hour playtest retention — testers voluntarily play "one more day."

## M3 — MVP (feature-complete Tier 0–2)
Café tier: seating/ambience, marketing campaigns, loans, licenses & inspections, taxes. Skill tracks + first talent choices. Recipe experimentation (discovery puzzle, 25 recipes). Festival calendar (2 festivals). Competitor v1 (one rival, price/quality AI). Cloud save + auth v2 backend. PWA install + Capacitor debug build. Localization scaffolding (en/hi).
**Exit test**: 20-hour content depth; all sim invariants hold over 500-day bot runs.

## M4 — Beta (Tier 3, polish, live-ops rails)
Multi-outlet + managers + city map scene, specializations, investor system, leagues (async leaderboard windows), museum & collections, 20 story arcs, analytics, performance presets, device matrix pass, closed beta on Play Store internal track.
**Gate**: crash-free ≥ 99.5 %, D7 retention target met in beta cohort.

## Launch (1.0)
Tier 0–3 complete, 60+ recipes, 4 festivals, tutorial/FTUE polish, store listing, monetization: cosmetics + supporter pack only.

## Post-launch
**1.5**: Tier 4 national chain — franchising, manufacturing, distribution, second city. **2.0**: Tier 5 international — export markets, global events, prestige-free endgame (awards, leagues, story finale). **Expansions**: new cities as content packs, seasonal events pushed server-side, business leagues seasons, community recipe contests.

## Standing review board (run at every milestone, per brief <QUALITY>)
Creative Director (fantasy intact?) · Economy Designer (bot-run envelopes) · Android Perf (frame budget on reference device) · New Player (FTUE test) · Veteran (is Day 40 still making me think?) · QA (invariant suite). Findings logged in `docs/reviews/`.
