import { describe, expect, it } from 'vitest'
import { TIME_BALANCE } from '../../src/content/balance/time'
import { INGREDIENT_IDS, INGREDIENTS, type IngredientId } from '../../src/content/ingredients'
import { RECIPE_IDS, RECIPES } from '../../src/content/recipes'
import { Simulation } from '../../src/sim/core/engine'
import type { World } from '../../src/sim/core/world'
import { createWorld } from '../../src/sim/createWorld'

/**
 * Economy-bot suite (M1 exit test): scripted strategies auto-play whole
 * seasons and assert the economy's envelope — sane play is profitable by
 * day 5, exploitative play is punished, and nothing compounds to infinity.
 */

const tick = TIME_BALANCE.tickMs

interface BotResult {
  world: World
  dailyProfit: number[]
  dailyServed: number[]
}

type MorningPlan = (sim: Simulation, world: World) => void

function runBot(seed: number, days: number, plan: MorningPlan): BotResult {
  const sim = new Simulation(createWorld({ seed, createdAt: '2026-01-01T00:00:00.000Z' }))
  const dailyProfit: number[] = []
  const dailyServed: number[] = []
  for (let d = 0; d < days; d++) {
    plan(sim, sim.snapshot())
    sim.submit({ type: 'OpenShop' })
    sim.advance(tick)
    sim.fastForwardToEvening()
    const ledger = sim.snapshot().history.lastLedger!
    dailyProfit.push(ledger.profit)
    dailyServed.push(ledger.served)
    sim.submit({ type: 'CloseDay' })
    sim.advance(tick)
  }
  return { world: sim.snapshot(), dailyProfit, dailyServed }
}

/** Sensible shopkeeper: fair prices, buys roughly what the day needs. */
const balancedPlan: MorningPlan = (sim, world) => {
  for (const id of RECIPE_IDS) {
    sim.submit({ type: 'SetPrice', recipeId: id, price: RECIPES[id].expectedPrice })
  }
  const expectedCups = 14
  // Buy to cover the average cup's usage across the menu — planning for the
  // worst case on a perishable is exactly the waste the game punishes.
  const need: Record<IngredientId, number> = { tea: 0, milk: 0, sugar: 0, ginger: 0 }
  for (const id of RECIPE_IDS) {
    for (const [ing, amount] of Object.entries(RECIPES[id].usage)) {
      need[ing as IngredientId] += amount / RECIPE_IDS.length
    }
  }
  for (const ing of INGREDIENT_IDS) {
    const wanted = need[ing] * expectedCups
    const short = wanted - world.outlet.inventory[ing]
    if (short > 0) {
      const packs = Math.ceil(short / INGREDIENTS[ing].packSize)
      const cost = world.market.packPrices[ing] * packs
      if (cost <= world.company.cash) {
        sim.submit({ type: 'BuyIngredient', ingredientId: ing, packs })
      }
    }
  }
}

/** Price gouger: everything at max allowed price, same purchasing. */
const gougerPlan: MorningPlan = (sim, world) => {
  balancedPlan(sim, world)
  for (const id of RECIPE_IDS) {
    sim.submit({ type: 'SetPrice', recipeId: id, price: RECIPES[id].maxPrice })
  }
}

/** Absent owner: never buys anything, never touches prices. */
const idlePlan: MorningPlan = () => {}

describe('economy bots', () => {
  it('a sensible shopkeeper is cumulatively profitable by day 5', () => {
    const { dailyProfit, world } = runBot(101, 5, balancedPlan)
    const cumulative = dailyProfit.reduce((a, b) => a + b, 0)
    expect(cumulative).toBeGreaterThan(0)
    expect(world.company.cash).toBeGreaterThan(0)
  })

  it('regulars compound: served/day grows from week 1 to week 4', () => {
    const { dailyServed } = runBot(202, 28, balancedPlan)
    const week1 = dailyServed.slice(0, 7).reduce((a, b) => a + b, 0)
    const week4 = dailyServed.slice(21).reduce((a, b) => a + b, 0)
    expect(week4).toBeGreaterThan(week1)
  })

  it('price gouging serves fewer customers than fair pricing', () => {
    const fair = runBot(303, 14, balancedPlan)
    const gouged = runBot(303, 14, gougerPlan)
    const fairServed = fair.dailyServed.reduce((a, b) => a + b, 0)
    const gougedServed = gouged.dailyServed.reduce((a, b) => a + b, 0)
    expect(gougedServed).toBeLessThan(fairServed)
  })

  it('an absent owner sells the pantry then stalls — idling is not a strategy', () => {
    const { world, dailyServed } = runBot(404, 14, idlePlan)
    // No milk is ever bought, so no cup can ever be brewed.
    expect(dailyServed.reduce((a, b) => a + b, 0)).toBe(0)
    expect(world.company.cash).toBeLessThanOrEqual(500)
  })

  it('no runaway compounding: daily profit stays within a sane envelope over 60 days', () => {
    const { dailyProfit } = runBot(505, 60, balancedPlan)
    for (const p of dailyProfit) {
      expect(p).toBeGreaterThan(-400)
      expect(p).toBeLessThan(1000)
    }
  })

  it('cash can never go negative regardless of strategy', () => {
    const greedyBuyer: MorningPlan = (sim, world) => {
      // Try to buy far more than affordable — validation must stop it.
      for (const ing of INGREDIENT_IDS) {
        sim.submit({ type: 'BuyIngredient', ingredientId: ing, packs: 50 })
      }
      balancedPlan(sim, world)
    }
    const { world } = runBot(606, 10, greedyBuyer)
    expect(world.company.cash).toBeGreaterThanOrEqual(0)
  })

  it('bot runs are deterministic end to end', () => {
    const a = runBot(777, 30, balancedPlan)
    const b = runBot(777, 30, balancedPlan)
    expect(a.world).toEqual(b.world)
    expect(a.dailyProfit).toEqual(b.dailyProfit)
  })
})
