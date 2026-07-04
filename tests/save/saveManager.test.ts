import { describe, expect, it } from 'vitest'
import { LEGACY_SAVE_KEY, SAVE_KEY, SaveManager } from '../../src/platform/save/saveManager'
import { MemoryStore } from '../../src/platform/save/stores'
import { createWorld } from '../../src/sim/createWorld'

describe('SaveManager', () => {
  it('round-trips a world through save/load', async () => {
    const mgr = new SaveManager([new MemoryStore()])
    const world = createWorld({ seed: 11, createdAt: '2026-01-01T00:00:00.000Z' })
    world.company.cash = 777
    await mgr.save(world, '2026-07-04T10:00:00.000Z')
    expect(await mgr.load()).toEqual(world)
  })

  it('writes to all stores and the newest copy wins on load', async () => {
    const fast = new MemoryStore()
    const durable = new MemoryStore()
    const mgr = new SaveManager([fast, durable])

    const older = createWorld({ seed: 1, createdAt: '2026-01-01T00:00:00.000Z' })
    older.company.cash = 100
    const newer = createWorld({ seed: 1, createdAt: '2026-01-01T00:00:00.000Z' })
    newer.company.cash = 200

    await mgr.save(older, '2026-07-01T00:00:00.000Z')
    // Simulate the fast store being stale (e.g. localStorage evicted & rewritten elsewhere).
    await new SaveManager([durable]).save(newer, '2026-07-03T00:00:00.000Z')

    const loaded = await mgr.load()
    expect(loaded?.company.cash).toBe(200)
  })

  it('a corrupt copy in one store does not block a good copy in another', async () => {
    const broken = new MemoryStore()
    const healthy = new MemoryStore()
    await broken.set(SAVE_KEY, '{not json')
    const mgr = new SaveManager([broken, healthy])
    const world = createWorld({ seed: 3, createdAt: '2026-01-01T00:00:00.000Z' })
    await new SaveManager([healthy]).save(world, '2026-07-04T00:00:00.000Z')
    expect(await mgr.load()).toEqual(world)
  })

  it('returns null when nothing is saved', async () => {
    expect(await new SaveManager([new MemoryStore()]).load()).toBeNull()
  })

  it('clear() removes the save from every store', async () => {
    const a = new MemoryStore()
    const b = new MemoryStore()
    const mgr = new SaveManager([a, b])
    await mgr.save(createWorld({ seed: 9 }))
    await mgr.clear()
    expect(await mgr.load()).toBeNull()
    expect(await a.get(SAVE_KEY)).toBeNull()
    expect(await b.get(SAVE_KEY)).toBeNull()
  })

  it('imports a legacy prototype save without deleting it', async () => {
    const store = new MemoryStore()
    await store.set(
      LEGACY_SAVE_KEY,
      JSON.stringify({
        money: 950,
        xp: 120,
        level: 4,
        day: 900,
        totalServed: 60,
        totalEarned: 1800,
        upgrades: { tea_quality: 2 },
        settings: { stallName: 'Tapri No. 1' },
      }),
    )
    const mgr = new SaveManager([store])
    const world = await mgr.importLegacyPrototype()
    expect(world?.company.name).toBe('Tapri No. 1')
    expect(world?.company.cash).toBe(950)
    expect(await store.get(LEGACY_SAVE_KEY)).not.toBeNull()
  })

  it('returns null importing when no legacy save exists', async () => {
    expect(await new SaveManager([new MemoryStore()]).importLegacyPrototype()).toBeNull()
  })
})
