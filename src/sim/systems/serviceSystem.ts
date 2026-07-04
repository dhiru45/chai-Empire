import { ECONOMY } from '../../content/balance/economy'
import { EQUIPMENT_BALANCE } from '../../content/balance/equipment'
import { STAFF_BALANCE } from '../../content/balance/staff'
import { CUSTOMERS_BY_ID } from '../../content/customers'
import { type IngredientId } from '../../content/ingredients'
import { RECIPES } from '../../content/recipes'
import type { SimEvent } from '../core/events'
import { money } from '../core/money'
import { Rng } from '../core/rng'
import type { World } from '../core/world'
import { loseCustomer } from './customerSystem'
import { degradeEquipment, rollJam } from './equipmentSystem'
import { unitPrices } from './marketSystem'
import { activeStaff } from './staffSystem'
import { advanceStoryOnServe } from './storySystem'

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

/** Ticks to brew one cup: the player's fixed baseline, or hired staff's skill/speed. */
function ticksPerCup(world: World): number {
  const staff = activeStaff(world)
  if (!staff) return ECONOMY.serviceTicksPerCup
  const weighted = staff.skill * 0.5 + staff.speed * 0.5
  const frac = Math.max(
    0,
    Math.min(1, (weighted - STAFF_BALANCE.statMin) / (STAFF_BALANCE.statMax - STAFF_BALANCE.statMin)),
  )
  const ticks =
    STAFF_BALANCE.ticksPerCupAtMinSkill -
    frac * (STAFF_BALANCE.ticksPerCupAtMinSkill - STAFF_BALANCE.ticksPerCupAtMaxSkill)
  return Math.max(1, Math.round(ticks))
}

/**
 * One cup per cooldown window, brewed by hired staff if any (Tier 0: the
 * player is the staff). Equipment jams and staff mistakes are rolled here —
 * both make understaffing/undermaintenance a visible, felt cost rather than
 * a hidden stat.
 */
export function tickService(world: World): SimEvent[] {
  const events: SimEvent[] = []
  const outlet = world.outlet

  if (outlet.jamTicksRemaining > 0) {
    outlet.jamTicksRemaining -= 1
    return events
  }
  if (outlet.serviceCooldown > 0) {
    outlet.serviceCooldown -= 1
    return events
  }

  const staff = activeStaff(world)
  const rng = new Rng(world.rng.staff)

  while (outlet.queue.length > 0) {
    const entry = outlet.queue[0]!
    const recipe = RECIPES[entry.recipeId]
    if (!hasIngredients(world, recipe.usage)) {
      outlet.queue.shift()
      events.push(loseCustomer(world, entry.customerId, 'stock'))
      continue // try the next customer — they may want a cheaper cup we can still make
    }

    degradeEquipment(world)
    if (rollJam(world, rng)) {
      world.rng.staff = rng.state
      outlet.jamTicksRemaining = EQUIPMENT_BALANCE.jamTicks
      events.push({ type: 'EquipmentJammed' })
      return events // the customer stays queued; patience keeps ticking
    }

    if (staff && staff.fatigue >= STAFF_BALANCE.mistakeFatigueThreshold && rng.chance(STAFF_BALANCE.mistakeChance)) {
      outlet.queue.shift()
      consumeIngredients(world, recipe.usage) // wasted cup — ingredients still spent
      staff.fatigue = Math.min(100, staff.fatigue + STAFF_BALANCE.fatiguePerCup)
      events.push(loseCustomer(world, entry.customerId, 'mistake'))
      world.rng.staff = rng.state
      outlet.serviceCooldown = ticksPerCup(world)
      return events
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
    if (staff) staff.fatigue = Math.min(100, staff.fatigue + STAFF_BALANCE.fatiguePerCup)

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
    events.push(...advanceStoryOnServe(world, entry.customerId, satisfaction))
    world.rng.staff = rng.state
    outlet.serviceCooldown = ticksPerCup(world)
    break // one cup per cooldown window
  }

  world.rng.staff = rng.state
  return events
}
