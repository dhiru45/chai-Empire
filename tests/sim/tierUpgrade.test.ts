import { describe, expect, it } from 'vitest'
import { TIER_BALANCE } from '../../src/content/balance/tier'
import { TIME_BALANCE } from '../../src/content/balance/time'
import { Simulation } from '../../src/sim/core/engine'
import { createWorld } from '../../src/sim/createWorld'
import { effectiveQueueCapacity } from '../../src/sim/systems/customerSystem'

const tick = TIME_BALANCE.tickMs

describe('Tier 0 → 1 upgrade', () => {
  it('is rejected before enough customers are served or cash is available', () => {
    const poorButExperienced = createWorld({ seed: 1, createdAt: '2026-01-01T00:00:00.000Z' })
    poorButExperienced.company.lifetime.customersServed = TIER_BALANCE.stallUnlockServed
    poorButExperienced.company.cash = 10
    const simA = new Simulation(poorButExperienced)
    simA.submit({ type: 'UpgradeToStall' })
    expect(simA.advance(tick).some((e) => e.type === 'CommandRejected')).toBe(true)

    const richButNew = createWorld({ seed: 1, createdAt: '2026-01-01T00:00:00.000Z' })
    richButNew.company.cash = TIER_BALANCE.stallUpgradeCost
    richButNew.company.lifetime.customersServed = 0
    const simB = new Simulation(richButNew)
    simB.submit({ type: 'UpgradeToStall' })
    expect(simB.advance(tick).some((e) => e.type === 'CommandRejected')).toBe(true)
  })

  it('succeeds when qualified, deducting cost and raising tier + queue capacity', () => {
    const world = createWorld({ seed: 1, createdAt: '2026-01-01T00:00:00.000Z' })
    world.company.lifetime.customersServed = TIER_BALANCE.stallUnlockServed
    world.company.cash = TIER_BALANCE.stallUpgradeCost + 500
    // Serving this many customers also clears the serve-count quests; mark
    // them pre-completed so this test isolates the upgrade's own cash effect.
    for (const id of ['first_cup', 'morning_rush', 'regular_crowd', 'tapri_owner']) {
      if (world.quests[id]) world.quests[id]!.completed = true
    }
    const capacityBefore = effectiveQueueCapacity(world)
    const sim = new Simulation(world)
    sim.submit({ type: 'UpgradeToStall' })
    const events = sim.advance(tick)
    expect(events.some((e) => e.type === 'TierUpgraded' && e.tier === 1)).toBe(true)
    const after = sim.snapshot()
    expect(after.company.tier).toBe(1)
    expect(after.company.cash).toBe(500)
    expect(effectiveQueueCapacity(after)).toBeGreaterThan(capacityBefore)
    // Hiring pool is refreshed automatically so the morning panel has candidates.
    expect(after.candidates.length).toBeGreaterThan(0)
  })

  it('cannot be purchased twice', () => {
    const world = createWorld({ seed: 1, createdAt: '2026-01-01T00:00:00.000Z' })
    world.company.tier = 1
    world.company.cash = 10_000
    const sim = new Simulation(world)
    sim.submit({ type: 'UpgradeToStall' })
    expect(sim.advance(tick).some((e) => e.type === 'CommandRejected')).toBe(true)
  })
})
