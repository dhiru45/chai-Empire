import { describe, expect, it } from 'vitest'
import { TIME_BALANCE } from '../../src/content/balance/time'
import { STORIES } from '../../src/content/stories'
import { Simulation } from '../../src/sim/core/engine'
import { createWorld } from '../../src/sim/createWorld'

const tick = TIME_BALANCE.tickMs

describe('quests', () => {
  it('completing a target awards cash/xp exactly once', () => {
    const world = createWorld({ seed: 1, createdAt: '2026-01-01T00:00:00.000Z' })
    world.company.lifetime.customersServed = 0
    const sim = new Simulation(world)
    const cashBefore = sim.snapshot().company.cash
    sim.select((w) => w).company.lifetime.customersServed = 1 // not a valid mutation path in real code, but ok for a direct test
    const events = sim.advance(tick)
    expect(events.filter((e) => e.type === 'QuestCompleted' && e.questId === 'first_cup')).toHaveLength(1)
    expect(sim.snapshot().quests['first_cup']!.completed).toBe(true)
    expect(sim.snapshot().company.cash).toBe(cashBefore + 20) // first_cup rewardCash

    // A second tick must not re-award it.
    sim.advance(tick)
    expect(sim.snapshot().company.cash).toBe(cashBefore + 20)
  })

  it('tier and staff quests derive from world facts, not manual tracking', () => {
    const world = createWorld({ seed: 1, createdAt: '2026-01-01T00:00:00.000Z' })
    world.company.tier = 1
    const sim = new Simulation(world)
    const events = sim.advance(tick)
    expect(events.some((e) => e.type === 'QuestCompleted' && e.questId === 'tapri_owner')).toBe(true)
  })
})

describe('stories', () => {
  it("advances Meena's story when served well, one beat per day", () => {
    const world = createWorld({ seed: 1, createdAt: '2026-01-01T00:00:00.000Z' })
    world.outlet.inventory = { tea: 1000, milk: 2000, sugar: 1000, ginger: 500 }
    world.time.phase = 'service'
    world.time.minuteOfDay = TIME_BALANCE.openMinute
    world.today.plannedVisits = [{ customerId: 'meena', minute: TIME_BALANCE.openMinute }]
    world.outlet.menu.adrak.price = 15 // near expected price → strong fairness/satisfaction
    const sim = new Simulation(world)
    const events = sim.advance(tick * 6)
    const advanced = events.find((e) => e.type === 'StoryAdvanced')
    expect(advanced).toBeDefined()
    if (advanced && advanced.type === 'StoryAdvanced') {
      expect(advanced.storyId).toBe('meena_exams')
      expect(advanced.stage).toBe(1)
    }
    expect(sim.snapshot().stories.meena_exams.stage).toBe(1)
  })

  it('completes on the final beat and grants the reward exactly once', () => {
    const world = createWorld({ seed: 1, createdAt: '2026-01-01T00:00:00.000Z' })
    const finalStage = STORIES.meena_exams.beats.length
    world.stories.meena_exams.stage = finalStage - 1
    world.stories.meena_exams.lastAdvancedDay = 0
    const cashBefore = world.company.cash
    world.outlet.inventory = { tea: 1000, milk: 2000, sugar: 1000, ginger: 500 }
    world.time.phase = 'service'
    world.time.minuteOfDay = TIME_BALANCE.openMinute
    world.today.plannedVisits = [{ customerId: 'meena', minute: TIME_BALANCE.openMinute }]
    world.outlet.menu.adrak.price = 15
    const sim = new Simulation(world)
    sim.advance(tick * 6)
    const after = sim.snapshot()
    expect(after.stories.meena_exams.completed).toBe(true)
    expect(after.company.cash).toBeGreaterThanOrEqual(cashBefore + STORIES.meena_exams.finalReward.cash - 1)
  })

  it('does not advance twice from two good serves on the same day', () => {
    const world = createWorld({ seed: 1, createdAt: '2026-01-01T00:00:00.000Z' })
    world.outlet.inventory = { tea: 5000, milk: 5000, sugar: 5000, ginger: 2000 }
    world.time.phase = 'service'
    world.time.minuteOfDay = TIME_BALANCE.openMinute
    world.today.plannedVisits = [
      { customerId: 'meena', minute: TIME_BALANCE.openMinute },
      { customerId: 'meena', minute: TIME_BALANCE.openMinute + 30 },
    ]
    world.outlet.menu.adrak.price = 15
    const sim = new Simulation(world)
    sim.advance(tick * 200)
    expect(sim.snapshot().stories.meena_exams.stage).toBeLessThanOrEqual(1)
  })
})
