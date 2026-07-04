import { ECONOMY } from '../../content/balance/economy'
import { WEATHER_KINDS, WEATHER_TABLE, type WeatherKind } from '../../content/balance/weather'
import { CUSTOMERS } from '../../content/customers'
import { INGREDIENT_IDS, INGREDIENTS, type IngredientId } from '../../content/ingredients'
import { HEADLINES, MASTHEAD } from '../../content/newspaper'
import { money } from '../core/money'
import { Rng } from '../core/rng'
import type { World } from '../core/world'
import { rollDecision } from './decisionSystem'
import { effectivePackPrice, rollDealOffers } from './supplierSystem'

/** Today's price per unit (₹/g or ₹/ml) for each ingredient, deal discounts included. */
export function unitPrices(world: World): Record<IngredientId, number> {
  return Object.fromEntries(
    INGREDIENT_IDS.map((i) => [i, effectivePackPrice(world, i) / INGREDIENTS[i].packSize]),
  ) as Record<IngredientId, number>
}

function rollWeather(rng: Rng): WeatherKind {
  const total = WEATHER_KINDS.reduce((s, k) => s + WEATHER_TABLE[k].weight, 0)
  let roll = rng.float() * total
  for (const kind of WEATHER_KINDS) {
    roll -= WEATHER_TABLE[kind].weight
    if (roll < 0) return kind
  }
  return 'sunny'
}

/**
 * Bounded random walk on pack prices: each day moves ±maxDailyStepPct and is
 * clamped to [minMult, maxMult] × base, so prices wander believably but can
 * never spiral. The newspaper prints them, and a sharp milk price is a real
 * morning decision.
 */
function rollPackPrices(world: World, rng: Rng): void {
  for (const id of INGREDIENT_IDS) {
    const def = INGREDIENTS[id]
    const step = 1 + (rng.float() * 2 - 1) * ECONOMY.priceWalk.maxDailyStepPct
    const next = world.market.packPrices[id] * step
    const lo = def.basePackPrice * ECONOMY.priceWalk.minMult
    const hi = def.basePackPrice * ECONOMY.priceWalk.maxMult
    world.market.packPrices[id] = money(Math.min(hi, Math.max(lo, next)))
  }
}

function composeNewspaper(world: World, rng: Rng): void {
  const pool =
    rng.chance(0.6) && HEADLINES[world.market.weather].length > 0
      ? HEADLINES[world.market.weather]
      : HEADLINES.general
  world.news = {
    day: world.time.day,
    masthead: MASTHEAD,
    headline: rng.pick(pool),
    weather: world.market.weather,
  }
}

/**
 * Roll a fresh business day: weather, market prices, and the morning paper.
 * Called at world creation for day 1 and at every CloseDay for the next day.
 */
export function rollNewDay(world: World): void {
  const market = new Rng(world.rng.market)
  world.market.weather = rollWeather(market)
  rollPackPrices(world, market)
  world.rng.market = market.state

  const events = new Rng(world.rng.events)
  composeNewspaper(world, events)
  world.rng.events = events.state

  rollDealOffers(world)
  rollDecision(world)
}

/**
 * Decide who visits today and when — computed once at OpenShop so the whole
 * day is fixed the moment the shutters go up (no reroll-scumming mid-day).
 * Loyalty earned on previous days directly feeds visit probability: regulars
 * are the compounding asset of the Tier-0 game.
 */
export function buildVisitPlan(world: World): void {
  const rng = new Rng(world.rng.customers)
  const weatherMult = WEATHER_TABLE[world.market.weather].demandMult
  const visits: Array<{ customerId: string; minute: number }> = []
  for (const def of CUSTOMERS) {
    const state = world.customers[def.id]
    if (!state) continue
    const p = Math.min(
      0.95,
      (ECONOMY.loyalty.visitBase + (state.loyalty / 100) * ECONOMY.loyalty.visitLoyaltyBonus) *
        weatherMult,
    )
    if (rng.chance(p)) {
      visits.push({ customerId: def.id, minute: rng.int(def.window[0], def.window[1] - 1) })
    }
  }
  visits.sort((a, b) => a.minute - b.minute || a.customerId.localeCompare(b.customerId))
  world.rng.customers = rng.state
  world.today.plannedVisits = visits
  world.today.nextVisitIdx = 0
}
