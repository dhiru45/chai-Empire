import { TIME_BALANCE } from '../../content/balance/time'
import { hashLabel } from '../../sim/core/rng'
import type { SimTime } from '../../sim/core/time'
import {
  createWorldShell,
  WORLD_SCHEMA_VERSION,
  type MenuItem,
  type PlayerState,
  type QueueEntry,
  type World,
  type WorldMeta,
} from '../../sim/core/world'
import { rollNewDay } from '../../sim/systems/marketSystem'

/**
 * Save migration chain. Every save that ever existed must load through here:
 *
 *   v1 = the 2D prototype's GameState (localStorage key 'chaiEmpireState',
 *        no schemaVersion field — detected by shape)
 *   v2 = M0 foundation world (meta/time/player/company/rng only)
 *   v3 = M1 world (market, outlet, customer roster, day runtime)
 *   v4 = M2 world (tier, staff, suppliers, quests, stories, decisions)
 *
 * Each step defines its own explicit input shape rather than reusing the
 * *current* World types — that keeps old migrations correct even as those
 * types grow new required fields for later milestones.
 *
 * Saves from a *newer* schema than this build are refused loudly (the caller
 * should offer export) — never merged heuristically, which is how the
 * prototype's hydrateState corrupted shape changes silently.
 */
export class SaveMigrationError extends Error {}

export interface SaveFile {
  schemaVersion: number
  savedAt: string
  world: World
}

/** Shape of the 2D prototype save — only the fields the migration reads. */
interface LegacyPrototypeSave {
  money: number
  xp: number
  level: number
  day: number
  totalServed: number
  totalEarned: number
  upgrades: Record<string, number>
  settings?: { stallName?: string }
}

interface LifetimeStatsV2 {
  daysCompleted: number
  customersServed: number
  totalRevenue: number
}

/** M0 world shape (schema v2): meta/time/player/company/rng only. */
interface WorldV2 {
  meta: WorldMeta
  time: SimTime
  player: PlayerState
  company: { name: string; cash: number; lifetime: LifetimeStatsV2 }
  rng: Record<string, number>
}

/** M1 world shape (schema v3): adds market/outlet/roster/day-runtime. */
interface WorldV3 {
  meta: WorldMeta
  time: SimTime
  player: PlayerState
  company: { name: string; cash: number; lifetime: LifetimeStatsV2 }
  market: { weather: string; packPrices: Record<string, number> }
  outlet: {
    menu: Record<string, MenuItem>
    inventory: Record<string, number>
    queue: QueueEntry[]
    serviceCooldown: number
  }
  customers: World['customers']
  rng: Record<string, number>
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}

function isLegacyPrototypeSave(raw: unknown): raw is LegacyPrototypeSave {
  return (
    isRecord(raw) &&
    typeof raw.money === 'number' &&
    typeof raw.level === 'number' &&
    isRecord(raw.upgrades) &&
    !('schemaVersion' in raw) &&
    !('meta' in raw)
  )
}

function isSaveFile(raw: unknown): raw is SaveFile & { world: { meta: { schemaVersion: number } } } {
  return (
    isRecord(raw) &&
    typeof raw.schemaVersion === 'number' &&
    isRecord(raw.world) &&
    isRecord((raw.world as Record<string, unknown>).meta) &&
    typeof ((raw.world as Record<string, unknown>).meta as Record<string, unknown>)
      .schemaVersion === 'number'
  )
}

function num(v: unknown, fallback: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? v : fallback
}

/**
 * v1 → v2. Carries over the player's earned position (cash, level/xp,
 * lifetime stats, stall name). The prototype's day counter had a runaway bug
 * (it could advance 5×/sec), so day is re-derived from customers served.
 */
function migrateLegacyToV2(legacy: LegacyPrototypeSave): WorldV2 {
  const companyName = legacy.settings?.stallName?.trim() || 'My Tapri'
  // Deterministic seed from stable save facts, so re-importing the same
  // prototype save always produces the same world.
  const seed = hashLabel(
    `${companyName}|${Math.floor(num(legacy.totalEarned, 0))}|${Math.floor(num(legacy.totalServed, 0))}`,
  )
  const served = Math.max(0, Math.floor(num(legacy.totalServed, 0)))
  const day = Math.max(1, Math.min(365, Math.floor(served / 25) + 1))
  const shell = createWorldShell({ seed, companyName, createdAt: new Date().toISOString() })
  return {
    meta: { ...shell.meta, schemaVersion: 2, importedFromPrototype: true },
    time: { day, phase: 'morning', minuteOfDay: TIME_BALANCE.openMinute, tick: 0 },
    player: {
      name: 'Entrepreneur',
      xp: Math.max(0, Math.floor(num(legacy.xp, 0))),
      level: Math.max(1, Math.min(99, Math.floor(num(legacy.level, 1)))),
    },
    company: {
      name: companyName,
      cash: Math.max(0, Math.round(num(legacy.money, 0))),
      lifetime: {
        daysCompleted: day - 1,
        customersServed: served,
        totalRevenue: Math.max(0, Math.round(num(legacy.totalEarned, 0))),
      },
    },
    rng: shell.rng,
  }
}

/**
 * v2 → v3: adds market/outlet/roster/day-runtime around the carried core.
 * The world resumes at a fresh morning with day-1-style market rolls from
 * its own RNG streams (deterministic per save).
 */
function migrateV2ToV3(v2: WorldV2): World {
  const shell = createWorldShell({
    seed: v2.meta.saveSeed,
    playerName: v2.player.name,
    companyName: v2.company.name,
    createdAt: v2.meta.createdAt,
  })
  shell.meta = { ...v2.meta, schemaVersion: 3 }
  shell.time = {
    day: Math.max(1, Math.floor(num(v2.time?.day, 1))),
    phase: 'morning',
    minuteOfDay: TIME_BALANCE.openMinute,
    tick: Math.max(0, Math.floor(num(v2.time?.tick, 0))),
  }
  shell.player = v2.player
  shell.company = { ...shell.company, name: v2.company.name, cash: v2.company.cash, lifetime: { ...shell.company.lifetime, ...v2.company.lifetime } }
  shell.today.cashAtDayStart = shell.company.cash
  for (const [stream, state] of Object.entries(v2.rng)) {
    if (stream in shell.rng && typeof state === 'number') {
      shell.rng[stream as keyof typeof shell.rng] = state >>> 0
    }
  }
  rollNewDay(shell)
  return shell
}

/**
 * v3 → v4: adds business tier, staff, suppliers, missions, stories, and
 * dilemma cards. Mid-service queues aren't carried across a schema bump —
 * like v2→v3, the world always resumes at a fresh, freshly-rolled morning.
 */
function migrateV3ToV4(v3: WorldV3): World {
  const shell = createWorldShell({
    seed: v3.meta.saveSeed,
    playerName: v3.player.name,
    companyName: v3.company.name,
    createdAt: v3.meta.createdAt,
  })
  shell.meta = { ...v3.meta, schemaVersion: 4 }
  shell.time = {
    day: Math.max(1, Math.floor(num(v3.time?.day, 1))),
    phase: 'morning',
    minuteOfDay: TIME_BALANCE.openMinute,
    tick: Math.max(0, Math.floor(num(v3.time?.tick, 0))),
  }
  shell.player = v3.player
  shell.company = {
    ...shell.company,
    name: v3.company.name,
    cash: v3.company.cash,
    lifetime: { ...shell.company.lifetime, ...v3.company.lifetime },
  }
  shell.customers = v3.customers
  shell.today.cashAtDayStart = shell.company.cash
  shell.outlet = {
    ...shell.outlet,
    menu: v3.outlet.menu as World['outlet']['menu'],
    inventory: v3.outlet.inventory as World['outlet']['inventory'],
  }
  for (const [stream, state] of Object.entries(v3.rng)) {
    if (stream in shell.rng && typeof state === 'number') {
      shell.rng[stream as keyof typeof shell.rng] = state >>> 0
    }
  }
  rollNewDay(shell)
  return shell
}

/** Ordered migration steps keyed by the version they migrate FROM. */
const STEPS: Record<number, (world: never) => unknown> = {
  2: migrateV2ToV3 as (world: never) => unknown,
  3: migrateV3ToV4 as (world: never) => unknown,
}

function runChain(world: unknown, fromVersion: number): World {
  let current = world
  for (let v = fromVersion; v < WORLD_SCHEMA_VERSION; v++) {
    const step = STEPS[v]
    if (!step) throw new SaveMigrationError(`No migration path from schema ${v}.`)
    current = step(current as never)
  }
  return current as World
}

/** Load any known save format to the current World schema. */
export function migrateToLatest(raw: unknown): World {
  if (isSaveFile(raw)) {
    const version = raw.world.meta.schemaVersion
    if (version > WORLD_SCHEMA_VERSION) {
      throw new SaveMigrationError(
        `Save is from a newer version (schema ${version} > ${WORLD_SCHEMA_VERSION}). Update the app to load it.`,
      )
    }
    return runChain(raw.world, version)
  }
  if (isLegacyPrototypeSave(raw)) {
    return runChain(migrateLegacyToV2(raw), 2)
  }
  throw new SaveMigrationError('Unrecognized save format.')
}

/** Exposed for tests. */
export { migrateLegacyToV2, migrateV2ToV3, migrateV3ToV4 }
