import { createWorldShell, type CreateWorldOptions, type World } from './core/world'
import { rollNewDay } from './systems/marketSystem'

/**
 * A fresh, ready-to-play world: shell + day-1 market/weather/newspaper roll.
 * This is the entry point everything (UI, tests, migrations) should use;
 * createWorldShell exists only so core/world.ts stays free of system imports.
 */
export function createWorld(opts: CreateWorldOptions): World {
  const world = createWorldShell(opts)
  rollNewDay(world)
  return world
}
