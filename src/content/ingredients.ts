import { z } from 'zod'

/**
 * Tier-0 ingredients. Bought by the pack in the morning at that day's market
 * price; consumed per cup by recipes. Perishable stock is discarded at close
 * (waste appears as a P&L line) — overbuying milk is a real mistake.
 */
export const INGREDIENT_IDS = ['tea', 'milk', 'sugar', 'ginger'] as const
export type IngredientId = (typeof INGREDIENT_IDS)[number]

const IngredientDefSchema = z.object({
  id: z.enum(INGREDIENT_IDS),
  name: z.string().min(1),
  emoji: z.string().min(1),
  /** Display unit for stock amounts. */
  unit: z.enum(['g', 'ml']),
  /** Units per purchased pack. */
  packSize: z.number().positive(),
  /** Base market price per pack in ₹ (fluctuates daily, see marketSystem). */
  basePackPrice: z.number().positive(),
  /** Perishable stock is discarded at the end of each day. */
  perishable: z.boolean(),
})

export type IngredientDef = z.infer<typeof IngredientDefSchema>

export const INGREDIENTS: Record<IngredientId, IngredientDef> = {
  tea: IngredientDefSchema.parse({
    id: 'tea',
    name: 'Tea Leaves',
    emoji: '🍃',
    unit: 'g',
    packSize: 250,
    basePackPrice: 90,
    perishable: false,
  }),
  milk: IngredientDefSchema.parse({
    id: 'milk',
    name: 'Milk',
    emoji: '🥛',
    unit: 'ml',
    // 500 ml pouches: small enough that a cart can buy close to what the day
    // needs — spoilage should punish bad planning, not pack granularity.
    packSize: 500,
    basePackPrice: 28,
    perishable: true,
  }),
  sugar: IngredientDefSchema.parse({
    id: 'sugar',
    name: 'Sugar',
    emoji: '🍬',
    unit: 'g',
    packSize: 1000,
    basePackPrice: 45,
    perishable: false,
  }),
  ginger: IngredientDefSchema.parse({
    id: 'ginger',
    name: 'Ginger',
    emoji: '🫚',
    unit: 'g',
    packSize: 250,
    basePackPrice: 30,
    perishable: false,
  }),
}
