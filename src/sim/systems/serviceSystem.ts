import { ECONOMY } from '../../content/balance/economy'
import { CUSTOMERS_BY_ID } from '../../content/customers'
import { type IngredientId } from '../../content/ingredients'
import { RECIPES } from '../../content/recipes'
import type { SimEvent } from '../core/events'
import { money } from '../core/money'
import type { World } from '../core/world'
import { loseCustomer } from './customerSystem'
import { unitPrices } from './marketSystem'

function hasIngredients(world: World, usage: Partial<Record<IngredientId, number>>): boolean {
  for (const [ing, amount] of Object.entries(usage)) {
    if ((world.outlet.inventory[ing as IngredientId] ?? 0) < amount) return false
  }
  return true
}

function consumeIngredients(
  world: World,
  usage: Partial<Record<IngredientId, number>>,
): number {
  const prices = unitPrices(world)
  let cost = 0
  for (const [ing, amount] of Object.entries(usage)) {
    const id = ing as IngredientId
    world.outlet.inventory[id] -= amount
    cost += prices[id] * amount
  }
  return money(cost)
}

/**
 * Satisfaction per GDD §6.2: taste quality, price fairness against the
 * neighborhood's expected price, and how long they stood in the queue.
 */
function computeSatisfaction(quality: number, price: number, expected: number, waitMin: number, patienceMin: number): number {
  const w = ECONOMY.satisfactionWeights
  const fairness = Math.max(0, Math.min(1, 2 - price / expected))
  const waitFactor = Math.max(0, Math.min(1, 1 - waitMin / patienceMin))
  const s = w.quality * quality + w.fairness * fairness + w.wait * waitFactor
  return Math.max(0, Math.min(1, s))
}

/**
 * The cart brews one cup at a time (Tier 0: the player *is* the staff).
 * Each completed cup serves the front of the queue if stock allows;
 * out-of-stock customers walk off and cost loyalty — the price of a bad
 * morning purchasing plan.
 */
export function tickService(world: World): SimEvent[] {
  const events: SimEvent[] = []
  const outlet = world.outlet

  if (outlet.serviceCooldown > 0) {
    outlet.serviceCooldown -= 1
    return events
  }

  while (outlet.queue.length > 0) {
    const entry = outlet.queue[0]!
    const recipe = RECIPES[entry.recipeId]
    if (!hasIngredients(world, recipe.usage)) {
      outlet.queue.shift()
      events.push(loseCustomer(world, entry.customerId, 'stock'))
      continue // try the next customer — they may want a cheaper cup we can still make
    }

    outlet.queue.shift()
    const price = outlet.menu[entry.recipeId].price
    const cogs = consumeIngredients(world, recipe.usage)
    world.company.cash = money(world.company.cash + price)
    world.company.lifetime.customersServed += 1
    world.company.lifetime.totalRevenue = money(world.company.lifetime.totalRevenue + price)
    world.today.revenue = money(world.today.revenue + price)
    world.today.cogs = money(world.today.cogs + cogs)
    world.today.served += 1
    world.today.soldByRecipe[entry.recipeId] += 1

    const def = CUSTOMERS_BY_ID.get(entry.customerId)
    const state = world.customers[entry.customerId]
    let satisfaction = 0.6
    if (def && state) {
      const waitMin = world.time.minuteOfDay - entry.arrivedMinute
      satisfaction = computeSatisfaction(
        recipe.quality,
        price,
        recipe.expectedPrice,
        waitMin,
        def.patienceMin,
      )
      const delta = (satisfaction - ECONOMY.loyalty.pivot) * ECONOMY.loyalty.gainScale
      state.loyalty = Math.max(0, Math.min(100, state.loyalty + delta))
      state.visits += 1
      state.lastVisitDay = world.time.day
      state.lastSatisfaction = satisfaction
    }
    world.today.satisfactionSum += satisfaction

    events.push({
      type: 'CustomerServed',
      customerId: entry.customerId,
      recipeId: entry.recipeId,
      price,
      satisfaction,
    })
    outlet.serviceCooldown = ECONOMY.serviceTicksPerCup
    break // one cup per cooldown window
  }

  return events
}
