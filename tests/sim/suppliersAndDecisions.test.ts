import { describe, expect, it } from 'vitest'
import { TIME_BALANCE } from '../../src/content/balance/time'
import { DECISIONS } from '../../src/content/decisions'
import { SUPPLIERS } from '../../src/content/suppliers'
import { Simulation } from '../../src/sim/core/engine'
import { createWorld } from '../../src/sim/createWorld'

const tick = TIME_BALANCE.tickMs

describe('suppliers', () => {
  it('trust grows with every purchase from the matching supplier', () => {
    const sim = new Simulation(createWorld({ seed: 1, createdAt: '2026-01-01T00:00:00.000Z' }))
    const before = sim.snapshot().suppliers.gopal_dairy.trust
    sim.submit({ type: 'BuyIngredient', ingredientId: 'milk', packs: 2 })
    sim.advance(tick)
    expect(sim.snapshot().suppliers.gopal_dairy.trust).toBeGreaterThan(before)
  })

  it('an accepted deal discounts the pack price for its ingredient only', () => {
    const world = createWorld({ seed: 1, createdAt: '2026-01-01T00:00:00.000Z' })
    world.suppliers.gopal_dairy.offerPending = true
    const sim = new Simulation(world)
    const fullPrice = sim.snapshot().market.packPrices.milk
    sim.submit({ type: 'RespondSupplierDeal', supplierId: 'gopal_dairy', accept: true })
    sim.advance(tick)
    const after = sim.snapshot()
    expect(after.suppliers.gopal_dairy.deal).not.toBeNull()
    const discounted = after.suppliers.gopal_dairy.deal!.discountPct
    expect(discounted).toBe(SUPPLIERS.gopal_dairy.dealDiscountPct)

    const cashBefore = after.company.cash
    sim.submit({ type: 'BuyIngredient', ingredientId: 'milk', packs: 1 })
    sim.advance(tick)
    const paid = cashBefore - sim.snapshot().company.cash
    expect(paid).toBeCloseTo(fullPrice * (1 - discounted), 1)
  })

  it('honoring the daily commitment advances the deal toward completion', () => {
    const world = createWorld({ seed: 1, createdAt: '2026-01-01T00:00:00.000Z' })
    world.suppliers.gopal_dairy.offerPending = true
    const sim = new Simulation(world)
    sim.submit({ type: 'RespondSupplierDeal', supplierId: 'gopal_dairy', accept: true })
    sim.advance(tick)
    const dealDaysAtStart = sim.snapshot().suppliers.gopal_dairy.deal!.daysLeft
    const minPacks = sim.snapshot().suppliers.gopal_dairy.deal!.dailyMinPacks
    sim.submit({ type: 'BuyIngredient', ingredientId: 'milk', packs: minPacks })
    sim.advance(tick)
    sim.submit({ type: 'OpenShop' })
    sim.advance(tick)
    sim.fastForwardToEvening()
    const after = sim.snapshot().suppliers.gopal_dairy
    if (after.deal) {
      expect(after.deal.daysLeft).toBe(dealDaysAtStart - 1)
    } else {
      // Duration was 1 day for this content — completing is also valid.
      expect(dealDaysAtStart).toBe(1)
    }
  })

  it('missing the daily commitment breaks the deal and costs trust', () => {
    const world = createWorld({ seed: 1, createdAt: '2026-01-01T00:00:00.000Z' })
    world.suppliers.gopal_dairy.trust = 50
    world.suppliers.gopal_dairy.offerPending = true
    const sim = new Simulation(world)
    sim.submit({ type: 'RespondSupplierDeal', supplierId: 'gopal_dairy', accept: true })
    sim.advance(tick)
    const trustAfterAccept = sim.snapshot().suppliers.gopal_dairy.trust
    // No BuyIngredient this morning — the commitment is missed.
    sim.submit({ type: 'OpenShop' })
    sim.advance(tick)
    const events = sim.fastForwardToEvening()
    expect(events.some((e) => e.type === 'SupplierDealBroken')).toBe(true)
    const after = sim.snapshot().suppliers.gopal_dairy
    expect(after.deal).toBeNull()
    expect(after.trust).toBeLessThan(trustAfterAccept)
  })

  it('declining a deal clears the offer without creating one', () => {
    const world = createWorld({ seed: 1, createdAt: '2026-01-01T00:00:00.000Z' })
    world.suppliers.gopal_dairy.offerPending = true
    const sim = new Simulation(world)
    sim.submit({ type: 'RespondSupplierDeal', supplierId: 'gopal_dairy', accept: false })
    sim.advance(tick)
    const after = sim.snapshot().suppliers.gopal_dairy
    expect(after.offerPending).toBe(false)
    expect(after.deal).toBeNull()
  })
})

describe('decisions', () => {
  it('resolving applies the chosen option effects and counts toward lifetime stats', () => {
    const world = createWorld({ seed: 1, createdAt: '2026-01-01T00:00:00.000Z' })
    world.pendingDecision = { id: 'rain_awning' }
    const sim = new Simulation(world)
    const cashBefore = sim.snapshot().company.cash
    sim.submit({ type: 'ResolveDecision', optionIndex: 0 }) // "Patch it (₹25)"
    sim.advance(tick)
    const after = sim.snapshot()
    expect(after.pendingDecision).toBeNull()
    expect(after.company.cash).toBe(cashBefore - 25)
    expect(after.company.lifetime.decisionsResolved).toBe(1)
  })

  it('rejects an out-of-range option or resolving with nothing pending', () => {
    const world = createWorld({ seed: 1, createdAt: '2026-01-01T00:00:00.000Z' })
    world.pendingDecision = { id: 'rain_awning' }
    const sim = new Simulation(world)
    sim.submit({ type: 'ResolveDecision', optionIndex: 99 })
    expect(sim.advance(tick).some((e) => e.type === 'CommandRejected')).toBe(true)

    const clean = new Simulation(createWorld({ seed: 2 }))
    clean.submit({ type: 'ResolveDecision', optionIndex: 0 })
    expect(clean.advance(tick).some((e) => e.type === 'CommandRejected')).toBe(true)
  })

  it('a staff-only decision never rolls without a hired staff member', () => {
    // Over many fresh mornings with no staff, health_inspector etc. may roll,
    // but power_cut (requiresStaff) must not appear.
    for (let seed = 1; seed <= 40; seed++) {
      const world = createWorld({ seed, createdAt: '2026-01-01T00:00:00.000Z' })
      if (world.pendingDecision) {
        expect(DECISIONS[world.pendingDecision.id].requiresStaff).not.toBe(true)
      }
    }
  })
})
