import { describe, expect, it } from 'vitest'
import { TIME_BALANCE } from '../../src/content/balance/time'
import { Simulation } from '../../src/sim/core/engine'
import { formatClock } from '../../src/sim/core/time'
import { createWorld } from '../../src/sim/createWorld'
import { selectHud } from '../../src/sim/selectors/hud'

describe('day cycle', () => {
  it('starts on day 1 in the morning at opening time', () => {
    const sim = new Simulation(createWorld({ seed: 1 }))
    const hud = selectHud(sim.snapshot())
    expect(hud.day).toBe(1)
    expect(hud.phase).toBe('morning')
    expect(hud.clock).toBe(formatClock(TIME_BALANCE.openMinute))
  })

  it('time is frozen during morning until OpenShop', () => {
    const sim = new Simulation(createWorld({ seed: 1 }))
    sim.advance(60_000)
    expect(sim.snapshot().time.minuteOfDay).toBe(TIME_BALANCE.openMinute)
    expect(sim.snapshot().time.phase).toBe('morning')
  })

  it('OpenShop starts service and the clock advances to evening', () => {
    const sim = new Simulation(createWorld({ seed: 1 }))
    sim.submit({ type: 'OpenShop' })
    const opened = sim.advance(TIME_BALANCE.tickMs)
    expect(opened).toContainEqual({ type: 'PhaseChanged', day: 1, phase: 'service' })

    const events = sim.fastForwardToEvening()
    expect(events).toContainEqual({ type: 'PhaseChanged', day: 1, phase: 'evening' })
    const w = sim.snapshot()
    expect(w.time.phase).toBe('evening')
    expect(w.time.minuteOfDay).toBe(TIME_BALANCE.closeMinute)
  })

  it('CloseDay advances to the next morning and counts the day', () => {
    const sim = new Simulation(createWorld({ seed: 1 }))
    sim.submit({ type: 'OpenShop' })
    sim.advance(TIME_BALANCE.tickMs)
    sim.fastForwardToEvening()
    sim.submit({ type: 'CloseDay' })
    const events = sim.advance(TIME_BALANCE.tickMs)
    expect(events).toContainEqual({ type: 'DayCompleted', day: 1 })
    const w = sim.snapshot()
    expect(w.time.day).toBe(2)
    expect(w.time.phase).toBe('morning')
    expect(w.company.lifetime.daysCompleted).toBe(1)
  })

  it('rejects out-of-phase commands without corrupting state', () => {
    const sim = new Simulation(createWorld({ seed: 1 }))
    sim.submit({ type: 'CloseDay' }) // it's morning
    const events = sim.advance(TIME_BALANCE.tickMs)
    expect(events.some((e) => e.type === 'CommandRejected')).toBe(true)
    expect(sim.snapshot().time.day).toBe(1)
    expect(sim.snapshot().time.phase).toBe('morning')
  })

  it('a service day lasts the configured number of ticks (~5 real minutes)', () => {
    const sim = new Simulation(createWorld({ seed: 1 }))
    sim.submit({ type: 'OpenShop' })
    sim.advance(TIME_BALANCE.tickMs)
    sim.fastForwardToEvening()
    const expectedTicks = Math.ceil(
      (TIME_BALANCE.closeMinute - TIME_BALANCE.openMinute) / TIME_BALANCE.simMinutesPerTick,
    )
    expect(sim.snapshot().time.tick).toBe(expectedTicks)
  })

  it('snapshot() is decoupled from internal state', () => {
    const sim = new Simulation(createWorld({ seed: 1 }))
    const snap = sim.snapshot()
    snap.company.cash = 999_999
    expect(sim.snapshot().company.cash).not.toBe(999_999)
  })
})
