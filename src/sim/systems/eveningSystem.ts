import { ECONOMY, xpForLevel } from '../../content/balance/economy'
import { INGREDIENT_IDS, INGREDIENTS, type IngredientId } from '../../content/ingredients'
import type { SimEvent } from '../core/events'
import { money } from '../core/money'
import type { World } from '../core/world'
import { unitPrices } from './marketSystem'

const LEVEL_CAP = 60

/**
 * Runs once when service closes: anyone still queued is turned away (shop's
 * shut), perishables spoil, the day's ledger is finalized into history, and
 * XP is awarded — so the evening review screen shows the complete truth.
 */
export function finalizeDay(world: World): SimEvent[] {
  const events: SimEvent[] = []

  // Closing time: remaining queue disperses without loyalty penalty — the
  // player already pays for it in lost revenue.
  for (const entry of world.outlet.queue) {
    world.today.lost.patience += 1
    events.push({ type: 'CustomerLeft', customerId: entry.customerId, reason: 'patience' })
  }
  world.outlet.queue = []
  world.outlet.serviceCooldown = 0

  // Perishables spoil overnight, valued at today's unit prices.
  const prices = unitPrices(world)
  let waste = 0
  for (const id of INGREDIENT_IDS) {
    if (!INGREDIENTS[id].perishable) continue
    waste += world.outlet.inventory[id as IngredientId] * prices[id as IngredientId]
    world.outlet.inventory[id as IngredientId] = 0
  }
  waste = money(waste)

  const t = world.today
  const avgSatisfaction = t.served > 0 ? t.satisfactionSum / t.served : 0
  const profit = money(t.revenue - t.cogs - waste)

  let xp = ECONOMY.xp.dayBase
  xp += Math.max(0, Math.floor(profit / ECONOMY.xp.profitPerXp))
  xp += Math.floor(t.served / ECONOMY.xp.servedPerXp)
  if (t.served > 0 && avgSatisfaction >= ECONOMY.xp.satisfactionThreshold) {
    xp += ECONOMY.xp.satisfactionBonus
  }

  world.history.lastLedger = {
    day: world.time.day,
    weather: world.market.weather,
    revenue: t.revenue,
    purchases: t.purchases,
    cogs: t.cogs,
    waste,
    profit,
    served: t.served,
    lostTotal: t.lost.price + t.lost.full + t.lost.patience + t.lost.stock,
    lost: { ...t.lost },
    soldByRecipe: { ...t.soldByRecipe },
    avgSatisfaction,
    xpGained: xp,
  }

  world.player.xp += xp
  while (world.player.level < LEVEL_CAP && world.player.xp >= xpForLevel(world.player.level)) {
    world.player.xp -= xpForLevel(world.player.level)
    world.player.level += 1
    events.push({ type: 'LevelUp', level: world.player.level })
  }

  return events
}
