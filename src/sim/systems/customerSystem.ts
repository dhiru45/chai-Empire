import { ECONOMY } from '../../content/balance/economy'
import { TIER_BALANCE } from '../../content/balance/tier'
import { CUSTOMERS_BY_ID, type CustomerDef } from '../../content/customers'
import { RECIPE_IDS, type RecipeId } from '../../content/recipes'
import type { SimEvent } from '../core/events'
import type { LostReason, World } from '../core/world'

function clampLoyalty(v: number): number {
  return Math.max(0, Math.min(100, v))
}

const LOSS_BY_REASON: Record<LostReason, number> = {
  patience: ECONOMY.loyalty.lossPatience,
  stock: ECONOMY.loyalty.lossStock,
  price: ECONOMY.loyalty.lossPrice,
  full: ECONOMY.loyalty.lossFull,
  mistake: ECONOMY.loyalty.lossMistake,
}

export function loseCustomer(world: World, customerId: string, reason: LostReason): SimEvent {
  const state = world.customers[customerId]
  if (state) {
    state.loyalty = clampLoyalty(state.loyalty + LOSS_BY_REASON[reason])
  }
  world.today.lost[reason] += 1
  return { type: 'CustomerLeft', customerId, reason }
}

/** Queue seats: a fixed stall (Tier 1+) seats more customers than a cart. */
export function effectiveQueueCapacity(world: World): number {
  return ECONOMY.queueCapacity + (world.company.tier >= 1 ? TIER_BALANCE.stallQueueCapacityBonus : 0)
}

/**
 * What this customer orders given today's menu: their favorite if it's on and
 * affordable, otherwise the cheapest enabled cup within budget, otherwise
 * nothing ("too pricey today, bhaiya"). Menu is locked during service, so
 * choosing at arrival is stable.
 */
export function chooseRecipe(world: World, def: CustomerDef): RecipeId | null {
  const fav = world.outlet.menu[def.favorite]
  if (fav.enabled && fav.price <= def.budget) return def.favorite
  let best: RecipeId | null = null
  for (const id of RECIPE_IDS) {
    const item = world.outlet.menu[id]
    if (!item.enabled || item.price > def.budget) continue
    if (best === null || item.price < world.outlet.menu[best].price) best = id
  }
  return best
}

/**
 * Arrivals and queue patience. Runs each service tick:
 *  - planned visitors whose minute has come walk up, pick a recipe, and join
 *    the queue (or bounce off a full queue / unaffordable menu),
 *  - queued customers whose patience has run out walk away.
 */
export function tickCustomers(world: World): SimEvent[] {
  const events: SimEvent[] = []
  const t = world.today
  const minute = world.time.minuteOfDay

  while (t.nextVisitIdx < t.plannedVisits.length) {
    const visit = t.plannedVisits[t.nextVisitIdx]!
    if (visit.minute > minute) break
    t.nextVisitIdx += 1
    const def = CUSTOMERS_BY_ID.get(visit.customerId)
    if (!def) continue
    if (world.outlet.queue.length >= effectiveQueueCapacity(world)) {
      events.push(loseCustomer(world, def.id, 'full'))
      continue
    }
    const recipeId = chooseRecipe(world, def)
    if (recipeId === null) {
      events.push(loseCustomer(world, def.id, 'price'))
      continue
    }
    world.outlet.queue.push({ customerId: def.id, arrivedMinute: visit.minute, recipeId })
    events.push({ type: 'CustomerArrived', customerId: def.id, recipeId })
  }

  // Patience check — anyone who has waited past their limit leaves.
  for (let i = world.outlet.queue.length - 1; i >= 0; i--) {
    const entry = world.outlet.queue[i]!
    const def = CUSTOMERS_BY_ID.get(entry.customerId)
    const patience = def?.patienceMin ?? 10
    if (minute - entry.arrivedMinute > patience) {
      world.outlet.queue.splice(i, 1)
      events.push(loseCustomer(world, entry.customerId, 'patience'))
    }
  }

  return events
}
