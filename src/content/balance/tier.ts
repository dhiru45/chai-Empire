import { z } from 'zod'

/** Tier 0→1 transition: the cart becomes a fixed tapri stall (GDD §2). */
const TierBalanceSchema = z.object({
  stallUpgradeCost: z.number().positive(),
  /** Minimum lifetime cups served before the upgrade is offered. */
  stallUnlockServed: z.number().int().positive(),
  /** Stall raises the queue capacity — more seats, more trade. */
  stallQueueCapacityBonus: z.number().int().positive(),
})

export type TierBalance = z.infer<typeof TierBalanceSchema>

export const TIER_BALANCE: TierBalance = TierBalanceSchema.parse({
  stallUpgradeCost: 1200,
  stallUnlockServed: 60,
  stallQueueCapacityBonus: 3,
})
