# Chai Tycoon — Game Design Document (Phase 6)

Version 1.0 · 2026-07-04
Genre: Business Simulation RPG · Platform: Android (PWA + Capacitor) · Portrait · Low-poly 3D

## 0. Design pillars

1. **A day is a decision, not a wait.** Time advances in simulated business days. Every day the player makes real choices — menu, prices, staffing, purchasing — and the day's outcome is a *consequence*, not a faucet.
2. **People are the content.** Customers and employees are persistent named characters with memory. The emotional hook is "Ramesh the rickshaw driver has bought chai from me since Day 1," not "number went up."
3. **Every rupee has a job.** Money is earned against costs. Margin, not revenue, is the score that matters. Every purchase competes with another purchase.
4. **Expansion transforms the world.** Progress is visible in 3D: the cart gains a roof, the corner gains a stall, the street gains traffic, the city gains your brand.
5. **The player is a character.** Skills, talents, and specializations make *your* chai empire play differently from someone else's.

**Anti-pillars** (from the brief, enforced in every review): no tap-to-earn, no timers-as-content, no exponential number inflation, no pay/wait walls.

## 1. Core loop — the Business Day

The prototype's loop (watch timer → tap serve) is replaced by a three-beat day cycle. One full day ≈ 4–8 real minutes (player-pacing, see §1.4).

### 1.1 Morning — Plan (30–90 s of decisions)
- **Purchasing:** buy ingredients (tea, milk, sugar, spices, snacks) from suppliers. Prices fluctuate with market events; quality tiers affect taste score and cost. Milk spoils — overbuying is waste, underbuying is lost sales.
- **Menu & pricing:** choose which recipes are on today's menu and their prices. Price vs. neighborhood income vs. competitor prices drives demand.
- **Staffing:** assign employees to stations (brewing, counter, snacks, delivery), approve leave, respond to requests.
- **One decision card** (see §5): most mornings surface a situation — supplier offer, staff issue, inspector notice, festival prep — with 2–3 choices and real trade-offs.

### 1.2 Daytime — Service (2–5 min, interactive but not twitchy)
The 3D scene runs the day: customers walk up, order, are served by staff (or by the player at Tier 0 when there is no staff). The player is the **manager on the floor**, not the tapper:
- Handle **exceptions**: a VIP arrives, a machine breaks, a rush forms, an employee errs, a critic sits down. Each exception is a small choice or a 5-second minigame (e.g., brew-timing for a special order), never a reflex test.
- **Observe** to learn: thought bubbles reveal preferences ("too pricey", "best adrak in Nashik"), queue length shows capacity problems, waste bin shows overbrewing.
- The player can **fast-forward** service or let it run; nothing punishes inattention beyond the natural outcome of their morning plan.

### 1.3 Evening — Review (30–60 s)
- **Daily P&L**: revenue − ingredients − wages − rent − maintenance = profit. Presented as a ledger the player learns to read.
- **Newspaper** (retention centerpiece, §7): tomorrow's weather, market prices, city news, competitor moves, event foreshadowing.
- XP, relationship changes, quest progress awarded here. Save checkpoint.

### 1.4 Session pacing & offline
- A session of 10 minutes = 1–2 meaningful days. "One more day" is the compulsion unit.
- **Offline**: the business runs a conservative auto-simulation under the last plan (staff permitting — Tier 0 cart earns nothing offline because *you are* the staff; the first hire is transformative). Offline yield caps at 8 hours and is reported as a morning newspaper digest with events that queued up ("Sunita wants Tuesday off"). Idle progression exists but planning beats idling ~3:1.

## 2. Progression — six business tiers

| Tier | Business | Unlocks | Days (approx) |
|---|---|---|---|
| 0 | Roadside cart | Core loop, first recipes, first regulars | 1–5 |
| 1 | Fixed tapri stall | First hire, snacks, licenses, rent | 5–15 |
| 2 | Chai café | Seating, ambience, menus, marketing, loans | 15–40 |
| 3 | Multi-outlet (city) | Managers, logistics, brand identity, rivals war | 40–90 |
| 4 | National chain | Franchising, manufacturing, distribution, HQ | 90–200 |
| 5 | International icon | Exports, new markets, global events | 200+ |

Each tier **changes the verbs**: Tier 0 you brew; Tier 2 you schedule; Tier 3 you delegate and set policy; Tier 4 you negotiate and strategize. Earlier outlets keep running (managed) — the world accumulates, never resets. **No prestige mechanic**: resets contradict pillar 2 (persistent relationships). Long-term replay value comes from specializations (§3.3) and new markets instead.

## 3. RPG layer

### 3.1 Entrepreneur level & XP
XP from profitable days, quests, relationship milestones, and firsts (never from raw taps). Level gates skill points and some licenses. Curve: `xpForLevel(n) = 100 · n^1.6` with XP sources scaling by tier so pace stays ~2–4 levels per tier.

### 3.2 Skills (five tracks, 0–10 each)
Skills grow by *use* (Cooking by brewing/recipe work, Negotiation by supplier deals…) and by training (money+time sink).

| Skill | Governs |
|---|---|
| **Cooking Mastery** | Recipe quality cap, experiment success, special orders |
| **Management** | Staff capacity, training speed, burnout resistance |
| **Negotiation** | Supplier prices, loan rates, rent, franchise terms |
| **Marketing** | Campaign effect, social-media growth, brand value gain |
| **Leadership** | Staff loyalty, manager effectiveness, public speaking events |

### 3.3 Talents & specializations
At levels 5/10/15/20… choose 1-of-3 **talents** (permanent, build-defining): e.g. *Masala Secrets* (unique recipe line), *Family Business* (staff loyalty floor), *Street Smart* (event options others don't get). At Tier 2, pick a **specialization** — Artisan (quality/price premium), Operator (volume/efficiency), or Brand Builder (marketing/franchise) — which reweights formulas and unlocks a distinct quest line. All three must be viable paths to Tier 5.

## 4. Business simulation systems

### 4.1 Staff
Persistent characters: name, portrait, personality (2 traits from a pool of 12), 4 stats (skill, speed, charm, stamina), wage, mood, loyalty, fatigue. They learn (stats grow with use), err when tired (wrong orders → unhappy customers), request raises when market value exceeds wage, form friendships (adjacent-station synergy), resign with notice when mood stays low, and can be promoted to managers (required for outlet #2+). Hiring is a candidate-pool choice with imperfect information (interview reveals ~2 of 4 stats; Management skill reveals more).

### 4.2 Customers
A persistent roster per neighborhood (~40–120 sims, pooled/aggregated beyond that — see TDD §6). Each has name, occupation, schedule, budget, taste preferences, patience, and **memory**: satisfaction history → loyalty tier (stranger → regular → devotee). Regulars greet you, order "the usual," tolerate one bad day, evangelize (spawn new customers), and *notice* changes ("prices went up, huh?"). Aggregate demand per neighborhood emerges from weather, day-of-week, festivals, price level, reputation, and competitor pressure.

### 4.3 Suppliers
3–5 per region with relationship meters. Trust unlocks credit terms, quality tiers, bulk pricing, and rare goods (mystery supplier events). Negotiation minigame is a 2–3 round offer/counter-offer with visible walk-away risk. Ingredient quality feeds the taste formula; a cheap-milk strategy is possible but reviews will say so.

### 4.4 Inventory, equipment, maintenance
Ingredients have shelf lives (milk 1 day, spices 30). Storage capacity is upgradeable. Equipment (stove, kettle, grinder, fridge…) has condition 0–100 degrading with use; low condition → slower service, breakdown risk, inspector citations. Repair (cheap, restores partially) vs. replace (money sink, better models).

### 4.5 Finance & government
- **Costs**: ingredients, wages, rent, utilities scaling with tier — targets ~60–75 % of revenue so margin is always the game.
- **Loans**: principal/interest/term; missing payments hits credit rating and investor confidence.
- **Licenses & inspections**: FSSAI-style license per outlet; scheduled + surprise inspections score hygiene (equipment condition, waste, staff training). Failing = fine + temporary closure, never save-ruin.
- **Taxes**: simple weekly % of profit at Tier 1+; deductible investments teach reinvestment.
- **Investors** (Tier 3+): capital in exchange for profit share + confidence meter that gates further raises.

### 4.6 Competition
Named rival brands per city (e.g. *Sharma Chai Corner*, *Brew Baron*) with visible outlets in the 3D world, price/quality positions, and simple strategies (undercut, quality war, expansion race). They react to the player and to events. Beating a rival is a quest arc (win their customers over weeks), not a single battle.

## 5. Events & dilemmas

Every event is a **situation with choices** (generalizing the prototype's health-inspector). Categories: market (supply shocks, price surges), weather (monsoon = +demand −supplies), civic (festival permits, road construction), people (staff crises, customer stories), opportunities (catering gigs, food critic, celebrity visit, TV feature), crises (economic dip, rival smear). Frequency ~1 major/day + ambient minor ones. Choices reference skills/talents (a Negotiation 6 option appears grey at Negotiation 4 — visible aspiration). Festival calendar (Diwali, Holi, monsoon season, cricket finals) provides scheduled peaks the player *prepares for* — the prototype's best event ideas, upgraded from passive buffs to preparation gameplay.

## 6. Economy design

### 6.1 Resource web (all persist, all matter)
**Cash** (operational) · **Expansion Capital** (Tier 3+, from investors/franchise fees, only spendable on expansion — separates daily loop from empire loop) · **Reputation** (per-outlet, 0–100, decays toward service quality — it's a *moving average*, not a ratchet) · **Brand Value** (company-wide, slow, drives franchise demand & customer acquisition) · **Research Points** (from experiments/R&D staff, buys recipes & tech) · **Supplier Trust / Employee Loyalty / Investor Confidence** (relationship meters gating options, not currencies to spend).

### 6.2 Core formulas (v1, tune in balance sheets `src/content/balance/`)
- **Taste** = recipeBase · ingredientQuality^0.5 · (1 + cookingSkill·0.03) · equipmentFactor
- **Demand** (per neighborhood/day) = footfall · seasonMult · weatherMult · (reputation/50)^0.7 · priceElasticity(price/expectedPrice) · competitorShare
- **priceElasticity(r)** = clamp(2 − r^1.4, 0.1, 1.6) — overpricing collapses demand smoothly, underpricing caps at +60 %
- **Satisfaction** = 0.45·taste + 0.25·speed + 0.15·ambience + 0.15·priceFairness → drives reputation delta and loyalty transitions
- **Reputation Δ/day** = (avgSatisfaction·100 − reputation) · 0.15 — mean-reverting, so reputation must be *maintained*
- **Cost scaling**: upgrade/expansion costs grow with tier ~×8–10 per tier while profit/day grows ~×6–8 → each tier takes slightly longer, softened by new income *types* (catering, franchise fees) so pace feels earned, not walled.

### 6.3 Sinks & anti-exploit
Sinks: wages (biggest), ingredients, rent, maintenance, taxes, training, marketing, R&D, licenses, interest, festival prep, cosmetics (stall decor — pure sink, visible in 3D). Anti-exploit: all randomness from a seeded per-day RNG (no reroll-scumming — same day replays identically); offline capped and conservative; server-side validation for leaderboards (plausibility check on profit/day vs. tier); no action is profitable in a pure loop (e.g., hire/fire has notice-period costs; buy/sell inventory has spread).

### 6.4 Number scale
Rupees stay human-scale: Tier 0 days net ₹100–400; Tier 5 company profit ~₹10–20 lakh/day, displayed in Indian notation (₹1.2 L, ₹3 Cr). Hard ceiling on meaningless growth: at Tier 5 the goals become non-monetary (brand, awards, story completion, leagues).

## 7. Retention (ethical)

- **Daily Newspaper** — one screen each morning: forecast, market prices, news, one teaser. The habit anchor.
- **Recipe Book** — 60+ recipes discovered via experimentation (ingredient-combination puzzle), suppliers, events, regions. Collection UI with lore.
- **Regulars' Stories** — multi-week micro-arcs for ~20 notable customers (the student's exams, the critic's redemption). Advance only by serving them well.
- **Museum of Milestones** — first cart, first hire, first ₹1000 day preserved as dioramas in your HQ.
- **Weekly market cycles & monthly challenges** — leagues (profit %, satisfaction) with cosmetic rewards only.
- **Festival calendar** — real-ish seasonal events with prep gameplay and exclusive recipes.
- No login-streak punishments, no FOMO countdowns on power, no energy system. Curiosity ("what's in tomorrow's paper?") over anxiety.

## 8. Presentation

Low-poly, warm palette (saffron/terracotta/cream/leaf-green), soft outlines, chunky proportions. Portrait camera: ~30° down-angle on the stall, pinch zoom between street view and counter view. Every upgrade has a visible mesh change; customers emote (icons + posture); day/night lighting cycle; monsoon rain, festival lights. Diegetic UI where possible (menu board is the actual menu board). One-hand thumb reach: primary actions in bottom 40 % of screen; 48 dp min targets; numbers readable at arm's length.

## 9. What we deliberately cut (and why)

- **Prestige/rebirth** — destroys persistent relationships (pillar 2).
- **Twitch minigames as core loop** — mobile + management fantasy conflict; minigames are optional garnish (≤5 s, skippable at small penalty).
- **Real-time multiplayer** — architecture stays multiplayer-ready (TDD §9), gameplay ships single-player; leagues are async.
- **Gacha/loot boxes** — monetization (later) limited to cosmetics, content expansions, and an optional "founder" supporter pack.
