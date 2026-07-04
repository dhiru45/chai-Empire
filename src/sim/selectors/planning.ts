import { INGREDIENT_IDS, INGREDIENTS, type IngredientId } from '../../content/ingredients'
import { RECIPE_IDS, RECIPES, recipeUnitCost, type RecipeId } from '../../content/recipes'
import { money } from '../core/money'
import type { DayLedger, NewspaperState, World } from '../core/world'
import { unitPrices } from '../systems/marketSystem'

/** Morning planning screen: purchasing, menu/pricing, and the paper. */
export interface PlanningView {
  cash: number
  newspaper: NewspaperState
  yesterday: DayLedger | null
  ingredients: Array<{
    id: IngredientId
    name: string
    emoji: string
    unit: string
    stock: number
    packSize: number
    packPrice: number
    /** Today's price vs. base, e.g. +12 means 12% dearer than usual. */
    priceDeltaPct: number
    perishable: boolean
    affordablePacks: number
  }>
  recipes: Array<{
    id: RecipeId
    name: string
    emoji: string
    enabled: boolean
    price: number
    minPrice: number
    maxPrice: number
    expectedPrice: number
    /** Ingredient cost per cup at today's prices. */
    unitCost: number
    marginPct: number
  }>
}

export function selectPlanning(world: World): PlanningView {
  const prices = unitPrices(world)
  return {
    cash: world.company.cash,
    newspaper: world.news,
    yesterday: world.history.lastLedger,
    ingredients: INGREDIENT_IDS.map((id) => {
      const def = INGREDIENTS[id]
      const packPrice = world.market.packPrices[id]
      return {
        id,
        name: def.name,
        emoji: def.emoji,
        unit: def.unit,
        stock: Math.round(world.outlet.inventory[id]),
        packSize: def.packSize,
        packPrice,
        priceDeltaPct: Math.round((packPrice / def.basePackPrice - 1) * 100),
        perishable: def.perishable,
        affordablePacks: Math.max(0, Math.floor(world.company.cash / packPrice)),
      }
    }),
    recipes: RECIPE_IDS.map((id) => {
      const def = RECIPES[id]
      const item = world.outlet.menu[id]
      const unitCost = money(recipeUnitCost(def, prices))
      return {
        id,
        name: def.name,
        emoji: def.emoji,
        enabled: item.enabled,
        price: item.price,
        minPrice: def.minPrice,
        maxPrice: def.maxPrice,
        expectedPrice: def.expectedPrice,
        unitCost,
        marginPct: item.price > 0 ? Math.round(((item.price - unitCost) / item.price) * 100) : 0,
      }
    }),
  }
}
