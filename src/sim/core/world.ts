import { ECONOMY } from '../../content/balance/economy'
import type { WeatherKind } from '../../content/balance/weather'
import { CUSTOMERS } from '../../content/customers'
import { INGREDIENT_IDS, INGREDIENTS, type IngredientId } from '../../content/ingredients'
import { RECIPE_IDS, RECIPES, type RecipeId } from '../../content/recipes'
import { Rng, seedStream } from './rng'
import { createSimTime, type SimTime } from './time'

/**
 * The World is the complete simulation state: plain serializable data, no
 * functions, no Dates, no wall-clock timestamps (createdAt is metadata only).
 * Systems read and mutate it; the save layer serializes it verbatim.
 *
 * Bump WORLD_SCHEMA_VERSION on any breaking shape change and add a migration
 * in src/platform/save/migrations.ts — saves are never merged heuristically.
 */
export const WORLD_SCHEMA_VERSION = 3

/** Named RNG streams. Add streams here as systems land; never share streams. */
export const RNG_STREAMS = ['time', 'customers', 'market', 'events'] as const
export type RngStream = (typeof RNG_STREAMS)[number]

export interface WorldMeta {
  schemaVersion: number
  /** Root seed; all RNG stream states derive from it at creation. */
  saveSeed: number
  /** ISO date of save creation — display metadata, never used by sim math. */
  createdAt: string
  /** Set when this world was migrated from the 2D prototype save. */
  importedFromPrototype?: boolean
}

export interface PlayerState {
  name: string
  /** XP within the current level (see xpForLevel). */
  xp: number
  level: number
}

export interface LifetimeStats {
  daysCompleted: number
  customersServed: number
  totalRevenue: number
}

export interface CompanyState {
  name: string
  /** Operational cash in rupees. */
  cash: number
  lifetime: LifetimeStats
}

export interface MarketState {
  /** Today's weather (the morning forecast is accurate at Tier 0). */
  weather: WeatherKind
  /** Today's price per pack for each ingredient. */
  packPrices: Record<IngredientId, number>
}

export interface MenuItem {
  enabled: boolean
  price: number
}

export interface QueueEntry {
  customerId: string
  arrivedMinute: number
  recipeId: RecipeId
}

export interface OutletState {
  menu: Record<RecipeId, MenuItem>
  /** Units on hand per ingredient (g/ml). */
  inventory: Record<IngredientId, number>
  queue: QueueEntry[]
  /** Ticks until the current cup is done; 0 = free to start the next. */
  serviceCooldown: number
}

/** Dynamic per-customer state; static identity lives in content/customers.ts. */
export interface CustomerState {
  id: string
  /** 0–100; drives visit frequency. Regulars are earned, not spawned. */
  loyalty: number
  visits: number
  lastVisitDay: number
  lastSatisfaction: number
}

export type LostReason = 'price' | 'full' | 'patience' | 'stock'

/** Running counters for the current business day; reset at CloseDay. */
export interface TodayState {
  /** Precomputed at OpenShop: who comes today and when (sorted by minute). */
  plannedVisits: Array<{ customerId: string; minute: number }>
  nextVisitIdx: number
  served: number
  lost: Record<LostReason, number>
  revenue: number
  /** Cash spent on ingredient packs this morning. */
  purchases: number
  /** Value of ingredients consumed, at today's unit prices. */
  cogs: number
  soldByRecipe: Record<RecipeId, number>
  satisfactionSum: number
}

export interface DayLedger {
  day: number
  weather: WeatherKind
  revenue: number
  purchases: number
  cogs: number
  waste: number
  /** revenue − cogs − waste (operating profit, not cash flow). */
  profit: number
  served: number
  lostTotal: number
  lost: Record<LostReason, number>
  soldByRecipe: Record<RecipeId, number>
  avgSatisfaction: number
  xpGained: number
}

export interface NewspaperState {
  day: number
  masthead: string
  headline: string
  weather: WeatherKind
}

export interface World {
  meta: WorldMeta
  time: SimTime
  player: PlayerState
  company: CompanyState
  market: MarketState
  outlet: OutletState
  customers: Record<string, CustomerState>
  today: TodayState
  news: NewspaperState
  history: { lastLedger: DayLedger | null }
  /** Serialized state of each named RNG stream (see core/rng.ts). */
  rng: Record<RngStream, number>
}

export function emptyToday(): TodayState {
  return {
    plannedVisits: [],
    nextVisitIdx: 0,
    served: 0,
    lost: { price: 0, full: 0, patience: 0, stock: 0 },
    revenue: 0,
    purchases: 0,
    cogs: 0,
    soldByRecipe: Object.fromEntries(RECIPE_IDS.map((r) => [r, 0])) as Record<RecipeId, number>,
    satisfactionSum: 0,
  }
}

export function defaultMenu(): Record<RecipeId, MenuItem> {
  return Object.fromEntries(
    RECIPE_IDS.map((r) => [r, { enabled: true, price: RECIPES[r].expectedPrice }]),
  ) as Record<RecipeId, MenuItem>
}

export function basePackPrices(): Record<IngredientId, number> {
  return Object.fromEntries(
    INGREDIENT_IDS.map((i) => [i, INGREDIENTS[i].basePackPrice]),
  ) as Record<IngredientId, number>
}

export interface CreateWorldOptions {
  seed: number
  playerName?: string
  companyName?: string
  createdAt?: string
}

/**
 * A fresh Tier-0 world. Note: day-1 market/newspaper are rolled by the caller
 * via marketSystem.rollNewDay so world creation and day rollover share one
 * code path (engine/tests import it; this module must not depend on systems).
 */
export function createWorldShell(opts: CreateWorldOptions): World {
  const rng = Object.fromEntries(
    RNG_STREAMS.map((s) => [s, seedStream(opts.seed, s)]),
  ) as Record<RngStream, number>

  const loyaltyRng = new Rng(seedStream(opts.seed, 'roster-init'))
  const customers = Object.fromEntries(
    CUSTOMERS.map((c) => [
      c.id,
      {
        id: c.id,
        loyalty: loyaltyRng.int(ECONOMY.loyalty.startMin, ECONOMY.loyalty.startMax),
        visits: 0,
        lastVisitDay: 0,
        lastSatisfaction: 0,
      } satisfies CustomerState,
    ]),
  )

  return {
    meta: {
      schemaVersion: WORLD_SCHEMA_VERSION,
      saveSeed: opts.seed >>> 0,
      createdAt: opts.createdAt ?? new Date().toISOString(),
    },
    time: createSimTime(),
    player: { name: opts.playerName ?? 'Entrepreneur', xp: 0, level: 1 },
    company: {
      name: opts.companyName ?? 'My Tapri',
      cash: ECONOMY.startingCash,
      lifetime: { daysCompleted: 0, customersServed: 0, totalRevenue: 0 },
    },
    market: { weather: 'sunny', packPrices: basePackPrices() },
    outlet: {
      menu: defaultMenu(),
      inventory: { ...ECONOMY.startingInventory },
      queue: [],
      serviceCooldown: 0,
    },
    customers,
    today: emptyToday(),
    news: { day: 1, masthead: '', headline: '', weather: 'sunny' },
    history: { lastLedger: null },
    rng,
  }
}
