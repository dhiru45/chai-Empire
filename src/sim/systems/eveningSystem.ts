import { ECONOMY, xpForLevel } from '../../content/balance/economy'
import { INGREDIENT_IDS, INGREDIENTS, type IngredientId } from '../../content/ingredients'
import type { SimEvent } from '../core/events'
import { money } from '../core/money'
import type { World } from '../core/world'
import { unitPrices } from './marketSystem'
import { evaluateQuests } from './missionSystem'
import { nightlyStaffUpkeep } from './staffSystem'
import { settleDeals } from './supplierSystem'

const LEVEL_CAP = 60

/**
 * Runs once when service closes: anyone still queued is turned away (shop's
 * shut), perishables spoil, staff are paid and may resign, supplier deals
 * are settled, reputation mean-reverts toward the day's satisfaction, the
 * ledger is finalized, and XP/levels are awarded — so the evening review
 * screen shows the complete truth in one pass.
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
  world.outlet.jamTicksRemaining = 0

  // Perishables spoil overnight, valued at today's unit prices.
  const prices = unitPrices(world)
  let waste = 0
  for (const id of INGREDIENT_IDS) {
    if (!INGREDIENTS[id].perishable) continue
    waste += world.outlet.inventory[id as IngredientId] * prices[id as IngredientId]
    world.outlet.inventory[id as IngredientId] = 0
  }
  waste = money(waste)

  events.push(...nightlyStaffUpkeep(world))
  events.push(...settleDeals(world))

  const t = world.today
  const avgSatisfaction = t.served > 0 ? t.satisfactionSum / t.served : 0
  const wages = t.wagesPaid
  const profit = money(t.revenue - t.cogs - waste - wages)

  if (t.served > 0) {
    const target = avgSatisfaction * 100
    world.outlet.reputation = Math.max(
      0,
      Math.min(100, world.outlet.reputation + (target - world.outlet.reputation) * ECONOMY.reputation.reversionRate),
    )
  }

  // Award any quests satisfied by the day's final numbers BEFORE the ledger
  // snapshot, so every rupee of reward cash appears in tonight's cash book —
  // rewards landing after the snapshot were the "ghost money" players saw.
  events.push(...evaluateQuests(world))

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
    wages,
    profit,
    rewards: t.rewards,
    decisionsNet: t.decisionsNet,
    repairs: t.repairs,
    upgradeSpend: t.upgradeSpend,
    cashStart: t.cashAtDayStart,
    cashEnd: world.company.cash,
    served: t.served,
    lostTotal: t.lost.price + t.lost.full + t.lost.patience + t.lost.stock + t.lost.mistake,
    lost: { ...t.lost },
    soldByRecipe: { ...t.soldByRecipe },
    avgSatisfaction,
    xpGained: xp,
    reputation: world.outlet.reputation,
  }

  world.player.xp += xp
  while (world.player.level < LEVEL_CAP && world.player.xp >= xpForLevel(world.player.level)) {
    world.player.xp -= xpForLevel(world.player.level)
    world.player.level += 1
    events.push({ type: 'LevelUp', level: world.player.level })
  }

  return events
}
