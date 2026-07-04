import { QUESTS, type QuestDef } from '../../content/quests'
import { SUPPLIER_IDS } from '../../content/suppliers'
import type { SimEvent } from '../core/events'
import { money } from '../core/money'
import type { World } from '../core/world'

/**
 * Progress is derived from World facts, never incremented by hand (the
 * prototype's best pattern — see docs/01-PROTOTYPE-AUDIT.md §2). Safe to
 * recompute after any mutation or migration.
 */
export function questProgress(world: World, def: QuestDef): number {
  switch (def.kind) {
    case 'served_total':
      return world.company.lifetime.customersServed
    case 'revenue_total':
      return world.company.lifetime.totalRevenue
    case 'reputation_at_least':
      return world.outlet.reputation
    case 'staff_hired':
      return Object.keys(world.staff).length
    case 'supplier_trust_at_least':
      return Math.max(...SUPPLIER_IDS.map((id) => world.suppliers[id].trust))
    case 'tier_at_least':
      return world.company.tier
    case 'day_at_least':
      return world.time.day
    case 'decisions_resolved':
      return world.company.lifetime.decisionsResolved
    case 'story_stage':
      return def.storyId ? (world.stories[def.storyId as keyof typeof world.stories]?.stage ?? 0) : 0
  }
}

/** Recomputes all quest progress and awards newly-completed ones. */
export function evaluateQuests(world: World): SimEvent[] {
  const events: SimEvent[] = []
  for (const def of QUESTS) {
    const runtime = world.quests[def.id]
    if (!runtime || runtime.completed) continue
    runtime.progress = questProgress(world, def)
    if (runtime.progress >= def.target) {
      runtime.completed = true
      world.company.cash = money(world.company.cash + def.rewardCash)
      world.today.rewards = money(world.today.rewards + def.rewardCash)
      world.player.xp += def.rewardXp
      events.push({ type: 'QuestCompleted', questId: def.id })
    }
  }
  return events
}
