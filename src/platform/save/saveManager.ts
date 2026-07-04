import { WORLD_SCHEMA_VERSION, type World } from '../../sim/core/world'
import { migrateToLatest, SaveMigrationError, type SaveFile } from './migrations'
import type { KeyValueStore } from './stores'

export const SAVE_KEY = 'chai-tycoon:save'
/** The 2D prototype's localStorage key — read-only source for import. */
export const LEGACY_SAVE_KEY = 'chaiEmpireState'

/**
 * Writes the World to every configured store and loads the newest readable
 * copy back, running the migration chain on whatever it finds. Corrupt or
 * unreadable copies in one store never block a good copy in another.
 */
export class SaveManager {
  private stores: KeyValueStore[]

  constructor(stores: KeyValueStore[]) {
    if (stores.length === 0) throw new Error('SaveManager needs at least one store')
    this.stores = stores
  }

  async save(world: World, savedAt = new Date().toISOString()): Promise<void> {
    const file: SaveFile = { schemaVersion: WORLD_SCHEMA_VERSION, savedAt, world }
    const payload = JSON.stringify(file)
    await Promise.all(this.stores.map((s) => s.set(SAVE_KEY, payload)))
  }

  /**
   * Newest readable save wins (by savedAt). Returns null when no store has a
   * loadable save. Migration failures on a *recognized but newer* format are
   * rethrown so the UI can warn instead of silently starting over.
   */
  async load(): Promise<World | null> {
    const result = await this.loadWithMeta()
    return result?.world ?? null
  }

  /** Like load(), but also returns the wall-clock savedAt for offline-time math. */
  async loadWithMeta(): Promise<{ world: World; savedAt: string } | null> {
    let best: { savedAt: string; world: World } | null = null
    let newerVersionError: SaveMigrationError | null = null
    for (const store of this.stores) {
      const raw = await store.get(SAVE_KEY)
      if (!raw) continue
      try {
        const parsed: unknown = JSON.parse(raw)
        const savedAt =
          typeof (parsed as { savedAt?: unknown }).savedAt === 'string'
            ? (parsed as { savedAt: string }).savedAt
            : ''
        const world = migrateToLatest(parsed)
        if (!best || savedAt > best.savedAt) best = { savedAt, world }
      } catch (e) {
        if (e instanceof SaveMigrationError && /newer version/.test(e.message)) {
          newerVersionError = e
        }
        // Otherwise: corrupt copy in this store — try the next one.
      }
    }
    if (!best && newerVersionError) throw newerVersionError
    return best
  }

  async clear(): Promise<void> {
    await Promise.all(this.stores.map((s) => s.remove(SAVE_KEY)))
  }

  /**
   * One-time import of a 2D prototype save, if present. Does not delete the
   * legacy save — the legacy game remains playable until M2 feature parity.
   */
  async importLegacyPrototype(): Promise<World | null> {
    for (const store of this.stores) {
      const raw = await store.get(LEGACY_SAVE_KEY)
      if (!raw) continue
      try {
        return migrateToLatest(JSON.parse(raw))
      } catch {
        return null
      }
    }
    return null
  }
}
