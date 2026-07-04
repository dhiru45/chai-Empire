import { describe, expect, it } from 'vitest'
import { ECONOMY } from '../../src/content/balance/economy'
import { WEATHER_KINDS, type WeatherKind } from '../../src/content/balance/weather'
import { INGREDIENT_IDS, INGREDIENTS } from '../../src/content/ingredients'
import { createWorld } from '../../src/sim/createWorld'
import { rollNewDay } from '../../src/sim/systems/marketSystem'

describe('market system', () => {
  it('pack prices stay within the walk envelope over 500 days', () => {
    const world = createWorld({ seed: 314, createdAt: '2026-01-01T00:00:00.000Z' })
    for (let d = 0; d < 500; d++) {
      rollNewDay(world)
      for (const id of INGREDIENT_IDS) {
        const base = INGREDIENTS[id].basePackPrice
        const price = world.market.packPrices[id]
        expect(price).toBeGreaterThanOrEqual(base * ECONOMY.priceWalk.minMult - 1e-9)
        expect(price).toBeLessThanOrEqual(base * ECONOMY.priceWalk.maxMult + 1e-9)
      }
    }
  })

  it('all weather kinds occur with plausible frequency over 2000 days', () => {
    const world = createWorld({ seed: 42, createdAt: '2026-01-01T00:00:00.000Z' })
    const counts: Record<WeatherKind, number> = { sunny: 0, cloudy: 0, rain: 0, heatwave: 0 }
    const days = 2000
    for (let d = 0; d < days; d++) {
      rollNewDay(world)
      counts[world.market.weather] += 1
    }
    for (const kind of WEATHER_KINDS) {
      expect(counts[kind]).toBeGreaterThan(days * 0.03) // even the rarest shows up
    }
    expect(counts.sunny).toBeGreaterThan(counts.heatwave)
  })

  it('the newspaper is fresh every morning and forecasts the actual weather', () => {
    const world = createWorld({ seed: 8, createdAt: '2026-01-01T00:00:00.000Z' })
    expect(world.news.headline.length).toBeGreaterThan(0)
    expect(world.news.weather).toBe(world.market.weather)
    rollNewDay(world)
    expect(world.news.weather).toBe(world.market.weather)
  })
})
