import { describe, expect, it } from 'vitest'
import { TIME_BALANCE } from '../../src/content/balance/time'
import { Simulation } from '../../src/sim/core/engine'
import type { SimEvent } from '../../src/sim/core/events'
import { createWorld } from '../../src/sim/createWorld'
import type { World } from '../../src/sim/core/world'

/**
 * M0 exit test: a 200-business-day headless run is deterministic and sane.
 * This harness is the seed of the economy-bot suite — M1 bots will make
 * purchasing/pricing decisions here and assert margin envelopes.
 */
function runDays(seed: number, days: number): { world: World; events: SimEvent[] } {
  const world = createWorld({ seed, createdAt: '2026-01-01T00:00:00.000Z' })
  const sim = new Simulation(world)
  const events: SimEvent[] = []
  for (let d = 0; d < days; d++) {
    sim.submit({ type: 'OpenShop' })
    events.push(...sim.advance(TIME_BALANCE.tickMs))
    events.push(...sim.fastForwardToEvening())
    sim.submit({ type: 'CloseDay' })
    events.push(...sim.advance(TIME_BALANCE.tickMs))
  }
  return { world: sim.snapshot(), events }
}

describe('200-day headless simulation', () => {
  it('identical seed + commands produce identical worlds and event logs', () => {
    const a = runDays(20260704, 200)
    const b = runDays(20260704, 200)
    expect(a.world).toEqual(b.world)
    expect(a.events).toEqual(b.events)
  })

  it('different seeds produce different RNG states but the same calendar', () => {
    const a = runDays(1, 200)
    const b = runDays(2, 200)
    expect(a.world.time.day).toBe(b.world.time.day)
    expect(a.world.rng).not.toEqual(b.world.rng)
  })

  it('completes 200 days with a consistent calendar (no day-counter runaway)', () => {
    const { world, events } = runDays(7, 200)
    expect(world.time.day).toBe(201)
    expect(world.company.lifetime.daysCompleted).toBe(200)
    const completions = events.filter((e) => e.type === 'DayCompleted')
    expect(completions).toHaveLength(200)
    // Strictly sequential: the prototype's runaway-day bug class.
    completions.forEach((e, i) => {
      expect(e).toEqual({ type: 'DayCompleted', day: i + 1 })
    })
    expect(events.some((e) => e.type === 'CommandRejected')).toBe(false)
  })

  it('world survives a save/load round-trip mid-run without diverging', () => {
    const first = runDays(99, 50)
    const resumed = new Simulation(structuredClone(first.world)) // serialize boundary
    resumed.submit({ type: 'OpenShop' })
    resumed.advance(TIME_BALANCE.tickMs)
    resumed.fastForwardToEvening()
    resumed.submit({ type: 'CloseDay' })
    resumed.advance(TIME_BALANCE.tickMs)

    const straight = runDays(99, 51)
    expect(resumed.snapshot()).toEqual(straight.world)
  })
})
