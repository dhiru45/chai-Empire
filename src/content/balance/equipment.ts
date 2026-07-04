import { z } from 'zod'

/**
 * The cart's single kettle at Tier 0/1. Condition degrades with every cup
 * brewed; low condition risks a mid-service jam that stalls the queue until
 * it's repaired (evening) or clears itself with a delay.
 */
const EquipmentBalanceSchema = z.object({
  conditionPerCup: z.number().min(0),
  /** Below this condition, each cup risks a jam. */
  jamThreshold: z.number().min(0).max(100),
  jamChance: z.number().min(0).max(1),
  jamTicks: z.number().int().positive(),
  repairCost: z.number().min(0),
  repairRestore: z.number().min(0).max(100),
})

export type EquipmentBalance = z.infer<typeof EquipmentBalanceSchema>

export const EQUIPMENT_BALANCE: EquipmentBalance = EquipmentBalanceSchema.parse({
  conditionPerCup: 0.6,
  jamThreshold: 35,
  jamChance: 0.18,
  jamTicks: 6,
  repairCost: 80,
  repairRestore: 100,
})
