import { describe, expect, it } from 'vitest'
import { TIME_BALANCE } from '../../src/content/balance/time'
import { INGREDIENT_IDS, INGREDIENTS, type IngredientId } from '../../src/content/ingredients'
import { RECIPE_IDS, RECIPES } from '../../src/content/recipes'
import { Simulation } from '../../src/sim/core/engine'
import { money } from '../../src/sim/core/money'
import type { DayLedger, World } from '../../src/sim/core/world'
import { createWorld } from '../../src/sim/createWorld'

/**
 * Cash-book integrity (from a player bug report: HUD balance rose overnight
 * while the book showed a loss — quest rewards moved cash with no ledger
 * line). These invariants make that class of bug impossible to reintroduce:
 * every rupee that moves must appear in the ledger, and the ledger's closing
 * balance must equal the World's actual cash.
 */

const tick = TIME_BALANCE.tickMs

/** Sensible shopkeeper that also resolves dilemmas and repairs the kettle. */
function morningPlan(sim: Simulation, world: World): void {
  if (world.pendingDecision) {
    sim.submit({ type: 'ResolveDecision', optionIndex: 0 })
  }
  if (world.outlet.equipmentCondition < 40) {
    sim.submit({ type: 'RepairEquipment' })
  }
  for (const id of RECIPE_IDS) {
    sim.submit({ type: 'SetPrice', recipeId: id, price: RECIPES[id].expectedPrice })
  }
  const need: Record<IngredientId, number> = { tea: 0, milk: 0, sugar: 0, ginger: 0 }
  for (const id of RECIPE_IDS) {
    for (const [ing, amount] of Object.entries(RECIPES[id].usage)) {
      need[ing as IngredientId] += amount / RECIPE_IDS.length
    }
  }
  for (const ing of INGREDIENT_IDS) {
    const wanted = need[ing] * 14
    const short = wanted - world.outlet.inventory[ing]
    if (short > 0) {
      const packs = Math.ceil(short / INGREDIENTS[ing].packSize)
      sim.submit({ type: 'BuyIngredient', ingredientId: ing, packs })
    }
  }
}

function reconcile(l: DayLedger): number {
  return money(
    l.cashStart -
      l.purchases -
      l.repairs -
      l.upgradeSpend +
      l.decisionsNet +
      l.revenue -
      l.wages +
      l.rewards,
  )
}

describe('cash-book reconciliation', () => {
  it("every day's ledger reconciles start → end and matches the World's cash", () => {
    const sim = new Simulation(createWorld({ seed: 4242, createdAt: '2026-01-01T00:00:00.000Z' }))
    let sawRewards = false
    for (let d = 0; d < 25; d++) {
      morningPlan(sim, sim.snapshot())
      sim.submit({ type: 'OpenShop' })
      sim.advance(tick)
      sim.fastForwardToEvening()

      const world = sim.snapshot()
      const ledger = world.history.lastLedger!
      // The book's closing balance IS the HUD balance — no ghost money.
      expect(ledger.cashEnd).toBe(world.company.cash)
      // And the book internally adds up, line by line.
      expect(reconcile(ledger)).toBeCloseTo(ledger.cashEnd, 2)
      if (ledger.rewards > 0) sawRewards = true

      sim.submit({ type: 'CloseDay' })
      sim.advance(tick)
      // Next morning opens with exactly last night's balance.
      expect(sim.snapshot().today.cashAtDayStart).toBe(sim.snapshot().company.cash)
    }
    // The run must actually exercise the reward path (early quests complete fast).
    expect(sawRewards).toBe(true)
  })

  it('quest rewards earned at day-end land in that day’s book, not nowhere', () => {
    // Fresh world: "First Cup" (+₹20) completes on the first serve of day 1,
    // so day 1's ledger must carry a rewards line.
    const sim = new Simulation(createWorld({ seed: 7, createdAt: '2026-01-01T00:00:00.000Z' }))
    morningPlan(sim, sim.snapshot())
    sim.submit({ type: 'OpenShop' })
    sim.advance(tick)
    sim.fastForwardToEvening()
    const ledger = sim.snapshot().history.lastLedger!
    expect(ledger.served).toBeGreaterThan(0)
    expect(ledger.rewards).toBeGreaterThanOrEqual(20)
    expect(ledger.cashEnd).toBe(sim.snapshot().company.cash)
  })

  it('dilemma cash and repairs appear as their own book lines', () => {
    const sim = new Simulation(createWorld({ seed: 11, createdAt: '2026-01-01T00:00:00.000Z' }))
    let repairedDay: DayLedger | null = null
    let decisionDay: DayLedger | null = null
    for (let d = 0; d < 40 && (!repairedDay || !decisionDay); d++) {
      const w = sim.snapshot()
      const hadDecision = w.pendingDecision !== null
      const needsRepair = w.outlet.equipmentCondition < 40
      morningPlan(sim, w)
      sim.submit({ type: 'OpenShop' })
      sim.advance(tick)
      sim.fastForwardToEvening()
      const ledger = sim.snapshot().history.lastLedger!
      if (needsRepair && ledger.repairs > 0 && !repairedDay) repairedDay = ledger
      if (hadDecision && ledger.decisionsNet !== 0 && !decisionDay) decisionDay = ledger
      expect(ledger.cashEnd).toBe(sim.snapshot().company.cash)
      expect(reconcile(ledger)).toBeCloseTo(ledger.cashEnd, 2)
      sim.submit({ type: 'CloseDay' })
      sim.advance(tick)
    }
    expect(repairedDay).not.toBeNull()
    expect(decisionDay).not.toBeNull()
  })
})
