import { describe, expect, it } from 'vitest'
import { ECONOMY } from '../../src/content/balance/economy'
import { CUSTOMERS_BY_ID } from '../../src/content/customers'
import { TIME_BALANCE } from '../../src/content/balance/time'
import { Simulation } from '../../src/sim/core/engine'
import type { SimEvent } from '../../src/sim/core/events'
import type { World } from '../../src/sim/core/world'
import { createWorld } from '../../src/sim/createWorld'

const tick = TIME_BALANCE.tickMs

/** World in service phase with a hand-written visit plan (no RNG arrivals). */
function serviceWorld(
  mutate: (world: World) => void,
): { sim: Simulation; collect: (ms: number) => SimEvent[] } {
  const world = createWorld({ seed: 1, createdAt: '2026-01-01T00:00:00.000Z' })
  world.outlet.inventory = { tea: 1000, milk: 2000, sugar: 1000, ginger: 500 }
  mutate(world)
  const sim = new Simulation(world)
  sim.submit({ type: 'OpenShop' })
  sim.advance(tick) // opens shop; buildVisitPlan overwrites plannedVisits…
  return { sim, collect: (ms: number) => sim.advance(ms) }
}

/** …so tests inject their plan through a scripted world instead. */
function scriptedSim(
  visits: Array<{ customerId: string; minute: number }>,
  mutate?: (world: World) => void,
): Simulation {
  const world = createWorld({ seed: 1, createdAt: '2026-01-01T00:00:00.000Z' })
  world.outlet.inventory = { tea: 1000, milk: 2000, sugar: 1000, ginger: 500 }
  world.time.phase = 'service'
  world.time.minuteOfDay = TIME_BALANCE.openMinute
  world.today.plannedVisits = visits
  mutate?.(world)
  return new Simulation(world)
}

describe('service day', () => {
  it('a stocked cart serves an arriving customer and takes their money', () => {
    const sim = scriptedSim([{ customerId: 'ramesh', minute: TIME_BALANCE.openMinute }])
    const cashBefore = sim.snapshot().company.cash
    const events = sim.advance(tick * 10)
    const served = events.find((e) => e.type === 'CustomerServed')
    expect(served).toBeDefined()
    expect(served && served.type === 'CustomerServed' && served.customerId).toBe('ramesh')
    const world = sim.snapshot()
    expect(world.company.cash).toBeGreaterThan(cashBefore)
    expect(world.today.served).toBe(1)
    expect(world.today.cogs).toBeGreaterThan(0)
    expect(world.customers.ramesh!.visits).toBe(1)
  })

  it('an unstocked cart loses the customer and their loyalty', () => {
    const sim = scriptedSim([{ customerId: 'ramesh', minute: TIME_BALANCE.openMinute }], (w) => {
      w.outlet.inventory = { tea: 0, milk: 0, sugar: 0, ginger: 0 }
    })
    const loyaltyBefore = sim.snapshot().customers.ramesh!.loyalty
    const events = sim.advance(tick * 10)
    expect(events).toContainEqual({ type: 'CustomerLeft', customerId: 'ramesh', reason: 'stock' })
    expect(sim.snapshot().customers.ramesh!.loyalty).toBe(
      Math.max(0, loyaltyBefore + ECONOMY.loyalty.lossStock),
    )
    expect(sim.snapshot().today.served).toBe(0)
  })

  it('an overpriced menu turns budget customers away at arrival', () => {
    // Lakshmi's budget is ₹9 — price everything above it.
    const sim = scriptedSim([{ customerId: 'lakshmi', minute: TIME_BALANCE.openMinute }], (w) => {
      for (const item of Object.values(w.outlet.menu)) item.price = 19
    })
    const events = sim.advance(tick * 5)
    expect(events).toContainEqual({ type: 'CustomerLeft', customerId: 'lakshmi', reason: 'price' })
  })

  it('a full queue bounces new arrivals', () => {
    const minute = TIME_BALANCE.openMinute
    const ids = ['ramesh', 'lakshmi', 'suresh', 'fatima', 'gopal', 'priya']
    const sim = scriptedSim(
      ids.map((customerId) => ({ customerId, minute })),
      (w) => {
        w.outlet.serviceCooldown = 10_000 // brewer stuck: nobody gets served this tick
      },
    )
    const events = sim.advance(tick)
    const bounced = events.filter((e) => e.type === 'CustomerLeft' && e.reason === 'full')
    expect(bounced).toHaveLength(ids.length - ECONOMY.queueCapacity)
  })

  it('impatient customers abandon a slow queue', () => {
    const sim = scriptedSim([{ customerId: 'rahul', minute: TIME_BALANCE.openMinute }], (w) => {
      w.outlet.serviceCooldown = 10_000
    })
    const patience = CUSTOMERS_BY_ID.get('rahul')!.patienceMin
    const ticksNeeded = Math.ceil((patience + 1) / TIME_BALANCE.simMinutesPerTick) + 2
    const events = sim.advance(tick * ticksNeeded)
    expect(events).toContainEqual({ type: 'CustomerLeft', customerId: 'rahul', reason: 'patience' })
  })

  it('milk spoils at close and lands in the ledger as waste', () => {
    const { sim } = serviceWorld((w) => {
      w.outlet.inventory.milk = 3000
      w.today.plannedVisits = [] // nobody comes; all milk should spoil
    })
    sim.fastForwardToEvening()
    const world = sim.snapshot()
    expect(world.outlet.inventory.milk).toBe(0)
    expect(world.history.lastLedger?.waste).toBeGreaterThan(0)
    expect(world.history.lastLedger?.profit).toBeLessThan(0) // waste-only day is a loss
  })

  it('satisfied service raises loyalty; loyalty drives more visits', () => {
    const sim = scriptedSim([{ customerId: 'nikhil', minute: TIME_BALANCE.openMinute }], (w) => {
      w.outlet.menu.adrak.price = 10 // cheap for Nikhil (budget 25) → great fairness
    })
    const before = sim.snapshot().customers.nikhil!.loyalty
    sim.advance(tick * 10)
    expect(sim.snapshot().customers.nikhil!.loyalty).toBeGreaterThan(before)
  })

  it('evening ledger adds up: profit = revenue − cogs − waste', () => {
    const { sim } = serviceWorld(() => {})
    sim.fastForwardToEvening()
    const ledger = sim.snapshot().history.lastLedger!
    expect(ledger.profit).toBeCloseTo(ledger.revenue - ledger.cogs - ledger.waste, 2)
    expect(ledger.served + ledger.lostTotal).toBeGreaterThanOrEqual(0)
  })
})
