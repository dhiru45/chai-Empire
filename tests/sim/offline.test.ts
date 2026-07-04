import { describe, expect, it } from 'vitest'
import { TIME_BALANCE } from '../../src/content/balance/time'
import { Simulation } from '../../src/sim/core/engine'
import { createWorld } from '../../src/sim/createWorld'
import { runOfflineDays } from '../../src/sim/offline'

const tick = TIME_BALANCE.tickMs

describe('offline day replay', () => {
  it('simulates the requested number of days and reports totals', () => {
    const sim = new Simulation(createWorld({ seed: 1, createdAt: '2026-01-01T00:00:00.000Z' }))
    const dayBefore = sim.snapshot().time.day
    const summary = runOfflineDays(sim, 3)
    expect(summary.daysSimulated).toBe(3)
    expect(sim.snapshot().time.day).toBe(dayBefore + 3)
    expect(sim.snapshot().company.lifetime.daysCompleted).toBe(3)
  })

  it('is a no-op for zero or negative days', () => {
    const sim = new Simulation(createWorld({ seed: 1, createdAt: '2026-01-01T00:00:00.000Z' }))
    const before = sim.snapshot()
    const summary = runOfflineDays(sim, 0)
    expect(summary.daysSimulated).toBe(0)
    expect(sim.snapshot()).toEqual(before)
  })

  it('resolves an in-progress service day before simulating offline days', () => {
    const world = createWorld({ seed: 1, createdAt: '2026-01-01T00:00:00.000Z' })
    const sim = new Simulation(world)
    sim.submit({ type: 'OpenShop' })
    sim.advance(tick * 3) // mid-service when "closed"
    expect(sim.snapshot().time.phase).toBe('service')

    runOfflineDays(sim, 2)
    expect(sim.snapshot().time.phase).toBe('morning')
  })

  it('produces the same result as playing the same days live', () => {
    const a = new Simulation(createWorld({ seed: 42, createdAt: '2026-01-01T00:00:00.000Z' }))
    runOfflineDays(a, 5)

    const b = new Simulation(createWorld({ seed: 42, createdAt: '2026-01-01T00:00:00.000Z' }))
    for (let d = 0; d < 5; d++) {
      b.submit({ type: 'OpenShop' })
      b.advance(tick)
      b.fastForwardToEvening()
      b.submit({ type: 'CloseDay' })
      b.advance(tick)
    }
    expect(a.snapshot()).toEqual(b.snapshot())
  })

  it('never runs more days than requested, even capped at the balance ceiling', () => {
    const sim = new Simulation(createWorld({ seed: 1, createdAt: '2026-01-01T00:00:00.000Z' }))
    const summary = runOfflineDays(sim, TIME_BALANCE.offlineDayCap)
    expect(summary.daysSimulated).toBe(TIME_BALANCE.offlineDayCap)
  })
})
