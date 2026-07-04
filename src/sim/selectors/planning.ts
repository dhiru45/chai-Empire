import { EQUIPMENT_BALANCE } from '../../content/balance/equipment'
import { TIER_BALANCE } from '../../content/balance/tier'
import { DECISIONS } from '../../content/decisions'
import { INGREDIENT_IDS, INGREDIENTS, type IngredientId } from '../../content/ingredients'
import { RECIPE_IDS, RECIPES, recipeUnitCost, type RecipeId } from '../../content/recipes'
import { SUPPLIER_IDS, SUPPLIERS } from '../../content/suppliers'
import { money } from '../core/money'
import type { DayLedger, NewspaperState, StaffState, World } from '../core/world'
import { unitPrices } from '../systems/marketSystem'
import { effectivePackPrice } from '../systems/supplierSystem'

/** Morning planning screen: purchasing, menu/pricing, staffing, and the paper. */
export interface PlanningView {
  cash: number
  tier: 0 | 1
  reputation: number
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
    dealDiscountPct: number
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
    /** Cups of this recipe the current pantry can brew. */
    brewableCups: number
    /** Ingredient names missing for even one cup. */
    missing: string[]
  }>
  /** False when no enabled recipe can brew a single cup — opening is futile. */
  canBrewAny: boolean
  stallUpgrade: { eligible: boolean; cost: number; unlockServed: number; servedSoFar: number } | null
  equipment: { condition: number; repairCost: number; canRepair: boolean }
  staff: {
    hired: StaffState[]
    candidates: StaffState[]
    canHire: boolean
  }
  supplierOffers: Array<{
    supplierId: (typeof SUPPLIER_IDS)[number]
    name: string
    emoji: string
    ingredientName: string
    discountPct: number
    durationDays: number
    dailyMinPacks: number
    trust: number
  }>
  pendingDecision: {
    title: string
    icon: string
    prompt: string
    options: Array<{ label: string; description: string }>
  } | null
}

export function selectPlanning(world: World): PlanningView {
  const prices = unitPrices(world)
  const decision = world.pendingDecision
  const recipes = RECIPE_IDS.map((id) => {
    const def = RECIPES[id]
    const item = world.outlet.menu[id]
    const unitCost = money(recipeUnitCost(def, prices))
    let brewableCups = Infinity
    const missing: string[] = []
    for (const [ing, amount] of Object.entries(def.usage)) {
      const stock = world.outlet.inventory[ing as IngredientId] ?? 0
      brewableCups = Math.min(brewableCups, Math.floor(stock / amount))
      if (stock < amount) missing.push(INGREDIENTS[ing as IngredientId].name)
    }
    if (!Number.isFinite(brewableCups)) brewableCups = 0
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
      brewableCups,
      missing,
    }
  })
  return {
    canBrewAny: recipes.some((r) => r.enabled && r.brewableCups > 0),
    recipes,
    cash: world.company.cash,
    tier: world.company.tier,
    reputation: Math.round(world.outlet.reputation),
    newspaper: world.news,
    yesterday: world.history.lastLedger,
    ingredients: INGREDIENT_IDS.map((id) => {
      const def = INGREDIENTS[id]
      const packPrice = effectivePackPrice(world, id)
      const supplier = Object.values(SUPPLIERS).find((s) => s.ingredients.includes(id))!
      const deal = world.suppliers[supplier.id].deal
      return {
        id,
        name: def.name,
        emoji: def.emoji,
        unit: def.unit,
        stock: Math.round(world.outlet.inventory[id]),
        packSize: def.packSize,
        packPrice: money(packPrice),
        priceDeltaPct: Math.round((world.market.packPrices[id] / def.basePackPrice - 1) * 100),
        dealDiscountPct: deal && deal.ingredientId === id ? Math.round(deal.discountPct * 100) : 0,
        perishable: def.perishable,
        affordablePacks: Math.max(0, Math.floor(world.company.cash / packPrice)),
      }
    }),
    stallUpgrade:
      world.company.tier >= 1
        ? null
        : {
            eligible:
              world.company.lifetime.customersServed >= TIER_BALANCE.stallUnlockServed &&
              world.company.cash >= TIER_BALANCE.stallUpgradeCost,
            cost: TIER_BALANCE.stallUpgradeCost,
            unlockServed: TIER_BALANCE.stallUnlockServed,
            servedSoFar: world.company.lifetime.customersServed,
          },
    equipment: {
      condition: Math.round(world.outlet.equipmentCondition),
      repairCost: EQUIPMENT_BALANCE.repairCost,
      canRepair: world.outlet.equipmentCondition < 100 && world.company.cash >= EQUIPMENT_BALANCE.repairCost,
    },
    staff: {
      hired: Object.values(world.staff),
      candidates: world.candidates,
      canHire: world.company.tier >= 1 && Object.keys(world.staff).length === 0,
    },
    supplierOffers: SUPPLIER_IDS.filter((id) => world.suppliers[id].offerPending).map((id) => {
      const def = SUPPLIERS[id]
      return {
        supplierId: id,
        name: def.name,
        emoji: def.emoji,
        ingredientName: INGREDIENTS[def.ingredients[0]!].name,
        discountPct: Math.round(def.dealDiscountPct * 100),
        durationDays: def.dealDurationDays,
        dailyMinPacks: def.dealDailyMinPacks,
        trust: Math.round(world.suppliers[id].trust),
      }
    }),
    pendingDecision: decision
      ? {
          title: DECISIONS[decision.id].title,
          icon: DECISIONS[decision.id].icon,
          prompt: DECISIONS[decision.id].prompt,
          options: DECISIONS[decision.id].options.map((o) => ({ label: o.label, description: o.description })),
        }
      : null,
  }
}
