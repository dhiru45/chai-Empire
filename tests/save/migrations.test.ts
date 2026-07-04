import { describe, expect, it } from 'vitest'
import {
  migrateLegacyToV2,
  migrateToLatest,
  migrateV2ToV3,
  migrateV3ToV4,
  SaveMigrationError,
  type SaveFile,
} from '../../src/platform/save/migrations'
import { createWorld } from '../../src/sim/createWorld'
import { WORLD_SCHEMA_VERSION } from '../../src/sim/core/world'

/** A realistic 2D-prototype save (shape of src/legacy/game/types.ts GameState). */
const legacyFixture = {
  money: 12050,
  reputation: 87,
  xp: 2400,
  level: 18,
  day: 4813, // runaway-day bug: not to be trusted
  season: 'Monsoon',
  totalServed: 520,
  totalEarned: 48900,
  brewProgress: 42,
  stock: 8,
  maxStock: 35,
  baseSeats: 4,
  orders: [],
  upgrades: { tea_quality: 5, masala: 3, seats: 5, delivery: 2, franchise: 1 },
  quests: [],
  leaderboard: [],
  settings: { sound: true, music: false, stallName: 'Kadak Corner' },
  screen: 'game',
}

describe('legacy prototype migration (v1 → latest)', () => {
  it('carries earned position all the way to the current schema', () => {
    const world = migrateToLatest(legacyFixture)
    expect(world.meta.schemaVersion).toBe(WORLD_SCHEMA_VERSION)
    expect(world.meta.importedFromPrototype).toBe(true)
    expect(world.company.cash).toBe(12050)
    expect(world.company.name).toBe('Kadak Corner')
    expect(world.player.level).toBe(18)
    expect(world.player.xp).toBe(2400)
    expect(world.company.lifetime.customersServed).toBe(520)
    expect(world.company.lifetime.totalRevenue).toBe(48900)
    // v3 additions are fully formed:
    expect(Object.keys(world.customers).length).toBeGreaterThanOrEqual(25)
    expect(world.outlet.menu.plain.enabled).toBe(true)
    expect(world.market.packPrices.milk).toBeGreaterThan(0)
    expect(world.news.headline.length).toBeGreaterThan(0)
    // v4 additions are fully formed:
    expect(world.company.tier).toBe(0)
    expect(world.company.lifetime.decisionsResolved).toBe(0)
    expect(world.outlet.equipmentCondition).toBe(100)
    expect(world.outlet.reputation).toBe(50)
    expect(Object.keys(world.quests).length).toBeGreaterThan(0)
  })

  it('re-derives day from serves instead of trusting the buggy counter', () => {
    const world = migrateToLatest(legacyFixture)
    expect(world.time.day).toBe(Math.floor(520 / 25) + 1)
    expect(world.time.day).toBeLessThan(100)
    expect(world.time.phase).toBe('morning')
  })

  it('is deterministic — importing twice gives the same world seed', () => {
    const a = migrateLegacyToV2(legacyFixture)
    const b = migrateLegacyToV2(legacyFixture)
    expect(a.meta.saveSeed).toBe(b.meta.saveSeed)
    expect(a.rng).toEqual(b.rng)
  })

  it('clamps hostile/corrupt numeric fields', () => {
    const world = migrateToLatest({
      ...legacyFixture,
      money: -5000,
      level: 4000,
      xp: Number.NaN,
    })
    expect(world.company.cash).toBe(0)
    expect(world.player.level).toBe(99)
    expect(world.player.xp).toBe(0)
  })
})

describe('v2 → v3 migration', () => {
  it('adds market/outlet/roster around the carried core', () => {
    const v2 = migrateLegacyToV2(legacyFixture)
    const world = migrateV2ToV3(v2)
    expect(world.meta.schemaVersion).toBe(3)
    expect(world.player).toEqual(v2.player)
    expect(world.company.name).toBe(v2.company.name)
    expect(world.company.cash).toBe(v2.company.cash)
    expect(world.company.lifetime).toEqual({ ...v2.company.lifetime, decisionsResolved: 0 })
    expect(world.time.day).toBe(v2.time.day)
    expect(world.time.phase).toBe('morning')
    expect(world.outlet.inventory.tea).toBeGreaterThan(0)
    expect(world.today.plannedVisits).toEqual([])
  })
})

describe('v3 → v4 migration', () => {
  it('adds tier/staff/suppliers/quests/stories around the carried core', () => {
    const v2 = migrateLegacyToV2(legacyFixture)
    const v3 = migrateV2ToV3(v2)
    const world = migrateV3ToV4(v3)
    expect(world.meta.schemaVersion).toBe(4)
    expect(world.company.name).toBe(v3.company.name)
    expect(world.company.cash).toBe(v3.company.cash)
    expect(world.company.tier).toBe(0)
    expect(world.company.lifetime.customersServed).toBe(v3.company.lifetime.customersServed)
    expect(world.company.lifetime.decisionsResolved).toBe(0)
    expect(world.outlet.menu).toEqual(v3.outlet.menu)
    expect(world.outlet.inventory).toEqual(v3.outlet.inventory)
    expect(world.outlet.equipmentCondition).toBe(100)
    expect(Object.keys(world.staff)).toHaveLength(0)
    expect(Object.keys(world.suppliers).length).toBeGreaterThan(0)
    expect(Object.keys(world.stories).length).toBeGreaterThan(0)
    expect(world.pendingDecision).toBeNull()
  })
})

describe('migrateToLatest', () => {
  it('passes a current save through unchanged', () => {
    const world = createWorld({ seed: 5, createdAt: '2026-01-01T00:00:00.000Z' })
    const file: SaveFile = {
      schemaVersion: WORLD_SCHEMA_VERSION,
      savedAt: '2026-01-02T00:00:00.000Z',
      world,
    }
    expect(migrateToLatest(JSON.parse(JSON.stringify(file)))).toEqual(world)
  })

  it('refuses saves from a newer schema instead of merging heuristically', () => {
    const world = createWorld({ seed: 5 })
    world.meta.schemaVersion = WORLD_SCHEMA_VERSION + 1
    const file = { schemaVersion: WORLD_SCHEMA_VERSION + 1, savedAt: '', world }
    expect(() => migrateToLatest(file)).toThrow(SaveMigrationError)
  })

  it('rejects garbage', () => {
    expect(() => migrateToLatest(null)).toThrow(SaveMigrationError)
    expect(() => migrateToLatest('chai')).toThrow(SaveMigrationError)
    expect(() => migrateToLatest({ hello: 'world' })).toThrow(SaveMigrationError)
  })
})
