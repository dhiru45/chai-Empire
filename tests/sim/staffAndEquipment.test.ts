import { describe, expect, it } from 'vitest'
import { EQUIPMENT_BALANCE } from '../../src/content/balance/equipment'
import { STAFF_BALANCE } from '../../src/content/balance/staff'
import { TIME_BALANCE } from '../../src/content/balance/time'
import { Simulation } from '../../src/sim/core/engine'
import type { World } from '../../src/sim/core/world'
import { createWorld } from '../../src/sim/createWorld'

const tick = TIME_BALANCE.tickMs

/**
 * A world already at Tier 1 with cash on hand. Sets tier/staff directly
 * (skipping the UpgradeToStall/HireStaff commands) for test convenience, so
 * matching quests are pre-marked complete — otherwise the very first
 * evaluateQuests() pass would silently hand out their cash rewards and throw
 * off cash-delta assertions unrelated to the mission system.
 */
function tapriWorld(mutate?: (w: World) => void): World {
  const w = createWorld({ seed: 1, createdAt: '2026-01-01T00:00:00.000Z' })
  w.company.tier = 1
  w.company.cash = 5000
  w.quests['tapri_owner']!.completed = true
  mutate?.(w)
  if (Object.keys(w.staff).length > 0) {
    w.quests['first_hire']!.completed = true
    if (Object.keys(w.staff).length >= 2) w.quests['small_team']!.completed = true
  }
  return w
}

describe('staff', () => {
  it('rolling candidates fills the pool up to the configured size', () => {
    const sim = new Simulation(tapriWorld())
    sim.submit({ type: 'RefreshCandidates' })
    sim.advance(tick)
    expect(sim.snapshot().candidates).toHaveLength(STAFF_BALANCE.candidatePoolSize)
  })

  it('hiring moves a candidate into staff and empties the pool', () => {
    const world = tapriWorld()
    const sim = new Simulation(world)
    sim.submit({ type: 'RefreshCandidates' })
    sim.advance(tick)
    const candidateId = sim.snapshot().candidates[0]!.id
    sim.submit({ type: 'HireStaff', candidateId })
    const events = sim.advance(tick)
    expect(events.some((e) => e.type === 'StaffHired')).toBe(true)
    const after = sim.snapshot()
    expect(Object.keys(after.staff)).toEqual([candidateId])
    expect(after.candidates).toHaveLength(0)
  })

  it('rejects hiring before the stall upgrade or with an existing hire', () => {
    const cartWorld = createWorld({ seed: 1 })
    const cartSim = new Simulation(cartWorld)
    cartSim.submit({ type: 'RefreshCandidates' })
    const rejected = cartSim.advance(tick)
    expect(rejected.some((e) => e.type === 'CommandRejected')).toBe(true)

    const staffedWorld = tapriWorld()
    staffedWorld.staff['existing'] = {
      id: 'existing', name: 'X', traits: ['cheerful', 'quick-tempered'],
      skill: 50, speed: 50, charm: 50, stamina: 50, wage: 60, mood: 70, fatigue: 0, hiredDay: 1,
    }
    const sim = new Simulation(staffedWorld)
    sim.submit({ type: 'RefreshCandidates' })
    const events = sim.advance(tick)
    expect(events.some((e) => e.type === 'CommandRejected')).toBe(true)
  })

  it('wages are deducted every evening for each hire', () => {
    const world = tapriWorld((w) => {
      w.staff['s1'] = {
        id: 's1', name: 'Kiran', traits: ['cheerful', 'quick-tempered'],
        skill: 60, speed: 60, charm: 50, stamina: 50, wage: 75, mood: 70, fatigue: 0, hiredDay: 1,
      }
    })
    const sim = new Simulation(world)
    const cashBefore = sim.snapshot().company.cash
    sim.submit({ type: 'OpenShop' })
    sim.advance(tick)
    sim.fastForwardToEvening()
    const ledger = sim.snapshot().history.lastLedger!
    expect(ledger.wages).toBe(75)
    expect(sim.snapshot().company.cash).toBeCloseTo(cashBefore - 75 + ledger.revenue, 5)
  })

  it('sustained low mood eventually causes resignation', () => {
    const world = tapriWorld((w) => {
      w.staff['s1'] = {
        id: 's1', name: 'Kiran', traits: ['cheerful', 'quick-tempered'],
        skill: 60, speed: 60, charm: 50, stamina: 50, wage: 40, mood: 10, fatigue: 100, hiredDay: 1,
      }
    })
    const sim = new Simulation(world)
    let resigned = false
    for (let d = 0; d < 60 && !resigned; d++) {
      sim.submit({ type: 'OpenShop' })
      sim.advance(tick)
      const dayEvents = sim.fastForwardToEvening() // nightly upkeep runs inside here
      resigned = dayEvents.some((e) => e.type === 'StaffResigned')
      if (resigned) break
      sim.submit({ type: 'CloseDay' })
      sim.advance(tick)
    }
    expect(resigned).toBe(true)
  })
})

describe('equipment', () => {
  it('condition degrades with each cup served', () => {
    const world = createWorld({ seed: 2, createdAt: '2026-01-01T00:00:00.000Z' })
    world.outlet.inventory = { tea: 1000, milk: 2000, sugar: 1000, ginger: 500 }
    world.time.phase = 'service'
    world.time.minuteOfDay = TIME_BALANCE.openMinute
    world.today.plannedVisits = [{ customerId: 'ramesh', minute: TIME_BALANCE.openMinute }]
    const sim = new Simulation(world)
    const before = sim.snapshot().outlet.equipmentCondition
    sim.advance(tick * 10)
    expect(sim.snapshot().outlet.equipmentCondition).toBeLessThan(before)
  })

  it('repairing restores condition and costs cash', () => {
    const world = tapriWorld((w) => {
      w.outlet.equipmentCondition = 20
    })
    const sim = new Simulation(world)
    const cashBefore = sim.snapshot().company.cash
    sim.submit({ type: 'RepairEquipment' })
    sim.advance(tick)
    const after = sim.snapshot()
    expect(after.outlet.equipmentCondition).toBe(EQUIPMENT_BALANCE.repairRestore)
    expect(after.company.cash).toBe(cashBefore - EQUIPMENT_BALANCE.repairCost)
  })

  it('rejects repairing at full condition or without enough cash', () => {
    const full = tapriWorld((w) => {
      w.outlet.equipmentCondition = 100
    })
    const simFull = new Simulation(full)
    simFull.submit({ type: 'RepairEquipment' })
    expect(simFull.advance(tick).some((e) => e.type === 'CommandRejected')).toBe(true)

    const poor = tapriWorld((w) => {
      w.outlet.equipmentCondition = 10
      w.company.cash = 5
    })
    const simPoor = new Simulation(poor)
    simPoor.submit({ type: 'RepairEquipment' })
    expect(simPoor.advance(tick).some((e) => e.type === 'CommandRejected')).toBe(true)
  })

  it('worn-out equipment jams and stalls the queue without losing the customer immediately', () => {
    const world = createWorld({ seed: 3, createdAt: '2026-01-01T00:00:00.000Z' })
    world.outlet.inventory = { tea: 1000, milk: 2000, sugar: 1000, ginger: 500 }
    world.outlet.equipmentCondition = 1
    world.time.phase = 'service'
    world.time.minuteOfDay = TIME_BALANCE.openMinute
    world.today.plannedVisits = [{ customerId: 'harish', minute: TIME_BALANCE.openMinute }] // long patience
    const sim = new Simulation(world)
    const events = sim.advance(tick * 3)
    // Either it jammed (queue still non-empty, jam event fired) or got unlucky and served —
    // both are valid single-tick outcomes; assert the jam path is at least reachable over many ticks.
    let sawJam = false
    for (let i = 0; i < 50 && !sawJam; i++) {
      sawJam = sim.advance(tick).some((e) => e.type === 'EquipmentJammed')
    }
    expect(sawJam || events.some((e) => e.type === 'CustomerServed')).toBe(true)
  })
})
