import { DECISIONS, DECISION_IDS, type DecisionEffect } from '../../content/decisions'
import { money } from '../core/money'
import { Rng } from '../core/rng'
import type { World } from '../core/world'
import { activeStaff } from './staffSystem'

/** Fixed daily chance a dilemma card appears, once none is already pending. */
const DECISION_CHANCE = 0.4

export function rollDecision(world: World): void {
  if (world.pendingDecision) return
  const rng = new Rng(world.rng.events)
  if (rng.chance(DECISION_CHANCE)) {
    const staffed = activeStaff(world) !== null
    const pool = DECISION_IDS.filter((id) => staffed || !DECISIONS[id].requiresStaff)
    world.pendingDecision = { id: rng.pick(pool) }
  }
  world.rng.events = rng.state
}

function applyEffect(world: World, effect: DecisionEffect): void {
  switch (effect.kind) {
    case 'cash': {
      const before = world.company.cash
      world.company.cash = money(Math.max(0, before + effect.amount))
      // Record the *actual* movement (the zero floor can truncate a penalty).
      world.today.decisionsNet = money(world.today.decisionsNet + (world.company.cash - before))
      return
    }
    case 'reputation':
      world.outlet.reputation = Math.max(0, Math.min(100, world.outlet.reputation + effect.amount))
      return
    case 'equipmentCondition':
      world.outlet.equipmentCondition = Math.max(
        0,
        Math.min(100, world.outlet.equipmentCondition + effect.amount),
      )
      return
    case 'staffMood': {
      const staff = activeStaff(world)
      if (staff) staff.mood = Math.max(0, Math.min(100, staff.mood + effect.amount))
      return
    }
    case 'none':
      return
  }
}

export function resolveDecision(world: World, optionIndex: number): boolean {
  if (!world.pendingDecision) return false
  const def = DECISIONS[world.pendingDecision.id]
  const option = def.options[optionIndex]
  if (!option) return false
  for (const effect of option.effects) applyEffect(world, effect)
  world.company.lifetime.decisionsResolved += 1
  world.pendingDecision = null
  return true
}
