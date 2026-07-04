import { z } from 'zod'
import { INGREDIENT_IDS, type IngredientId } from './ingredients'

/**
 * Three ingredient suppliers. Trust (0–100, per supplier) grows with every
 * purchase from them and occasionally unlocks a bulk-contract offer: accept
 * a discount in exchange for a daily minimum-purchase commitment; honoring
 * it grows trust further, breaking it costs more than it saved (GDD §4.3).
 */
export const SUPPLIER_IDS = ['gopal_dairy', 'nashik_traders', 'malwa_spice'] as const
export type SupplierId = (typeof SUPPLIER_IDS)[number]

const SupplierDefSchema = z.object({
  id: z.enum(SUPPLIER_IDS),
  name: z.string().min(1),
  emoji: z.string().min(1),
  ingredients: z.array(z.enum(INGREDIENT_IDS)).min(1),
  /** Trust gained per pack purchased from this supplier. */
  trustPerPurchase: z.number().positive(),
  /** Trust needed before a deal offer can roll. */
  dealTrustThreshold: z.number().min(0).max(100),
  dealDiscountPct: z.number().min(0).max(1),
  dealDurationDays: z.number().int().positive(),
  dealDailyMinPacks: z.number().int().positive(),
  /** Trust reward for completing a deal in full / penalty for breaking it. */
  dealCompleteTrust: z.number().positive(),
  dealBreakTrust: z.number().negative(),
})

export type SupplierDef = z.infer<typeof SupplierDefSchema>

export const SUPPLIERS: Record<SupplierId, SupplierDef> = {
  gopal_dairy: SupplierDefSchema.parse({
    id: 'gopal_dairy',
    name: "Gopal's Dairy",
    emoji: '🥛',
    ingredients: ['milk'],
    trustPerPurchase: 2,
    dealTrustThreshold: 30,
    dealDiscountPct: 0.15,
    dealDurationDays: 5,
    dealDailyMinPacks: 2,
    dealCompleteTrust: 15,
    dealBreakTrust: -20,
  }),
  nashik_traders: SupplierDefSchema.parse({
    id: 'nashik_traders',
    name: 'Nashik Traders',
    emoji: '🍃',
    ingredients: ['tea', 'sugar'],
    trustPerPurchase: 1.5,
    dealTrustThreshold: 35,
    dealDiscountPct: 0.12,
    dealDurationDays: 6,
    dealDailyMinPacks: 1,
    dealCompleteTrust: 12,
    dealBreakTrust: -15,
  }),
  malwa_spice: SupplierDefSchema.parse({
    id: 'malwa_spice',
    name: 'Malwa Spice Co.',
    emoji: '🫚',
    ingredients: ['ginger'],
    trustPerPurchase: 2.5,
    dealTrustThreshold: 25,
    dealDiscountPct: 0.2,
    dealDurationDays: 4,
    dealDailyMinPacks: 1,
    dealCompleteTrust: 14,
    dealBreakTrust: -18,
  }),
}

export function supplierForIngredient(ingredientId: IngredientId): SupplierDef {
  const found = Object.values(SUPPLIERS).find((s) => s.ingredients.includes(ingredientId))
  if (!found) throw new Error(`no supplier configured for ingredient ${ingredientId}`)
  return found
}
