import { z } from 'zod'

/**
 * Tier-0 economy tuning. Every gameplay-affecting constant lives here so
 * balance passes are data changes, and the economy-bot tests in
 * tests/sim/economyBots.test.ts assert against these values' consequences.
 */
const EconomyBalanceSchema = z.object({
  startingCash: z.number().positive(),
  /** Starter pantry so day 1 isn't a triple purchase; milk is deliberately absent. */
  startingInventory: z.object({
    tea: z.number().min(0),
    milk: z.number().min(0),
    sugar: z.number().min(0),
    ginger: z.number().min(0),
  }),
  /** Customers waiting at the cart before new arrivals walk away. */
  queueCapacity: z.number().int().positive(),
  /** Ticks to prepare one cup (0.75 sim-min each). */
  serviceTicksPerCup: z.number().int().positive(),
  /** Daily market price random walk. */
  priceWalk: z.object({
    maxDailyStepPct: z.number().min(0).max(1),
    minMult: z.number().positive(),
    maxMult: z.number().positive(),
  }),
  /** Satisfaction = wQuality·quality + wFairness·fairness + wWait·waitFactor. */
  satisfactionWeights: z.object({
    quality: z.number().min(0),
    fairness: z.number().min(0),
    wait: z.number().min(0),
  }),
  loyalty: z.object({
    /** loyaltyΔ = (satisfaction − pivot) · gainScale on each serve. */
    pivot: z.number().min(0).max(1),
    gainScale: z.number().positive(),
    /** Flat hits when a customer leaves unserved, by reason. */
    lossPatience: z.number().negative(),
    lossStock: z.number().negative(),
    lossPrice: z.number().negative(),
    lossFull: z.number().negative(),
    lossMistake: z.number().negative(),
    /** Visit probability = base + loyalty/100 · loyaltyBonus, × weather. */
    visitBase: z.number().min(0).max(1),
    visitLoyaltyBonus: z.number().min(0).max(1),
    /** New-roster customers start with loyalty in this range. */
    startMin: z.number().min(0).max(100),
    startMax: z.number().min(0).max(100),
  }),
  xp: z.object({
    dayBase: z.number().min(0),
    /** +1 XP per this much daily profit (never negative). */
    profitPerXp: z.number().positive(),
    /** +1 XP per this many cups served. */
    servedPerXp: z.number().positive(),
    satisfactionBonus: z.number().min(0),
    satisfactionThreshold: z.number().min(0).max(1),
  }),
  reputation: z.object({
    /** ΔreputationPerDay = (avgSatisfaction·100 − reputation) · reversionRate (GDD §6.2). */
    reversionRate: z.number().min(0).max(1),
  }),
})

export type EconomyBalance = z.infer<typeof EconomyBalanceSchema>

export const ECONOMY: EconomyBalance = EconomyBalanceSchema.parse({
  startingCash: 500,
  startingInventory: { tea: 250, milk: 0, sugar: 500, ginger: 0 },
  queueCapacity: 5,
  serviceTicksPerCup: 3,
  priceWalk: { maxDailyStepPct: 0.12, minMult: 0.7, maxMult: 1.5 },
  satisfactionWeights: { quality: 0.55, fairness: 0.25, wait: 0.2 },
  loyalty: {
    pivot: 0.55,
    gainScale: 20,
    lossPatience: -6,
    lossStock: -6,
    lossPrice: -3,
    lossFull: -3,
    lossMistake: -8,
    visitBase: 0.35,
    visitLoyaltyBonus: 0.35,
    startMin: 10,
    startMax: 30,
  },
  xp: {
    dayBase: 8,
    profitPerXp: 10,
    servedPerXp: 2,
    satisfactionBonus: 6,
    satisfactionThreshold: 0.7,
  },
  reputation: { reversionRate: 0.15 },
})

/** Cumulative XP needed to go from level n to n+1 (GDD §3.1). */
export function xpForLevel(level: number): number {
  return Math.floor(100 * Math.pow(level, 1.6))
}
