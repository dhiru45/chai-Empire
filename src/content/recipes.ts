import { z } from 'zod'
import { INGREDIENT_IDS, type IngredientId } from './ingredients'

/**
 * Tier-0 recipes. The player sets each recipe's menu price every morning;
 * expectedPrice is what the neighborhood considers fair and anchors the
 * price-fairness term of customer satisfaction.
 */
export const RECIPE_IDS = ['cutting', 'plain', 'adrak', 'kadak'] as const
export type RecipeId = (typeof RECIPE_IDS)[number]

const RecipeDefSchema = z
  .object({
    id: z.enum(RECIPE_IDS),
    name: z.string().min(1),
    emoji: z.string().min(1),
    /** Neighborhood's fair price anchor in ₹. */
    expectedPrice: z.number().positive(),
    /** Menu price bounds the player may set. */
    minPrice: z.number().positive(),
    maxPrice: z.number().positive(),
    /** Intrinsic taste quality 0–1 at Tier 0 (skill/quality modifiers come later). */
    quality: z.number().min(0).max(1),
    /** Ingredient units consumed per cup. */
    usage: z.partialRecord(z.enum(INGREDIENT_IDS), z.number().positive()),
  })
  .refine((r) => r.minPrice <= r.expectedPrice && r.expectedPrice <= r.maxPrice, {
    message: 'expectedPrice must lie within [minPrice, maxPrice]',
  })

export type RecipeDef = z.infer<typeof RecipeDefSchema>

export const RECIPES: Record<RecipeId, RecipeDef> = {
  cutting: RecipeDefSchema.parse({
    id: 'cutting',
    name: 'Cutting Chai',
    emoji: '🥃',
    expectedPrice: 8,
    minPrice: 4,
    maxPrice: 20,
    quality: 0.62,
    usage: { tea: 2, milk: 40, sugar: 5 },
  }),
  plain: RecipeDefSchema.parse({
    id: 'plain',
    name: 'Plain Chai',
    emoji: '☕',
    expectedPrice: 12,
    minPrice: 6,
    maxPrice: 30,
    quality: 0.68,
    usage: { tea: 3, milk: 80, sugar: 8 },
  }),
  adrak: RecipeDefSchema.parse({
    id: 'adrak',
    name: 'Adrak Chai',
    emoji: '🫚',
    expectedPrice: 15,
    minPrice: 8,
    maxPrice: 38,
    quality: 0.76,
    usage: { tea: 3, milk: 80, sugar: 8, ginger: 4 },
  }),
  kadak: RecipeDefSchema.parse({
    id: 'kadak',
    name: 'Kadak Chai',
    emoji: '🔥',
    expectedPrice: 14,
    minPrice: 7,
    maxPrice: 35,
    quality: 0.72,
    usage: { tea: 5, milk: 60, sugar: 8 },
  }),
}

/** Cost of one cup at the given per-unit ingredient prices. */
export function recipeUnitCost(
  recipe: RecipeDef,
  unitPrices: Record<IngredientId, number>,
): number {
  let cost = 0
  for (const [ing, amount] of Object.entries(recipe.usage)) {
    cost += (unitPrices[ing as IngredientId] ?? 0) * amount
  }
  return cost
}
