import { INGREDIENTS, type IngredientId } from '../../content/ingredients'
import { RECIPES, type RecipeId } from '../../content/recipes'
import { buildVisitPlan, rollNewDay } from '../systems/marketSystem'
import type { SimEvent } from './events'
import { money } from './money'
import { TIME_BALANCE } from '../../content/balance/time'
import { emptyToday, type World } from './world'

/**
 * Commands are the only way anything outside the sim mutates the World.
 * They are serializable, validated before application, and applied at tick
 * boundaries — together with the seeded RNG this makes every session a
 * replayable command log.
 *
 * Planning commands are morning-only: the plan is the gameplay, and locking
 * it at OpenShop is what makes the day's outcome a consequence.
 */
export type Command =
  | { type: 'SetPrice'; recipeId: RecipeId; price: number }
  | { type: 'SetRecipeEnabled'; recipeId: RecipeId; enabled: boolean }
  | { type: 'BuyIngredient'; ingredientId: IngredientId; packs: number }
  /** Morning → service: the plan is locked in and the shutters go up. */
  | { type: 'OpenShop' }
  /** Evening → next morning: the player has reviewed the day. */
  | { type: 'CloseDay' }

const MAX_PACKS_PER_PURCHASE = 50

/** Returns a rejection reason, or null when the command may be applied. */
export function validateCommand(world: World, command: Command): string | null {
  const phase = world.time.phase
  switch (command.type) {
    case 'SetPrice': {
      if (phase !== 'morning') return 'prices can only be changed in the morning'
      const def = RECIPES[command.recipeId]
      if (!Number.isFinite(command.price)) return 'price must be a number'
      if (command.price < def.minPrice || command.price > def.maxPrice) {
        return `price for ${def.name} must be ₹${def.minPrice}–₹${def.maxPrice}`
      }
      return null
    }
    case 'SetRecipeEnabled': {
      if (phase !== 'morning') return 'the menu can only be changed in the morning'
      if (!command.enabled) {
        const othersEnabled = Object.entries(world.outlet.menu).some(
          ([id, item]) => id !== command.recipeId && item.enabled,
        )
        if (!othersEnabled) return 'at least one recipe must stay on the menu'
      }
      return null
    }
    case 'BuyIngredient': {
      if (phase !== 'morning') return 'supplies can only be bought in the morning'
      if (!Number.isInteger(command.packs) || command.packs < 1) return 'packs must be a positive integer'
      if (command.packs > MAX_PACKS_PER_PURCHASE) return `max ${MAX_PACKS_PER_PURCHASE} packs at once`
      const cost = money(world.market.packPrices[command.ingredientId] * command.packs)
      if (cost > world.company.cash) return 'not enough cash'
      return null
    }
    case 'OpenShop':
      return phase === 'morning' ? null : `cannot OpenShop during ${phase}`
    case 'CloseDay':
      return phase === 'evening' ? null : `cannot CloseDay during ${phase}`
  }
}

/** Mutates the world. Caller must have validated the command first. */
export function applyCommand(world: World, command: Command): SimEvent[] {
  switch (command.type) {
    case 'SetPrice': {
      world.outlet.menu[command.recipeId].price = money(command.price)
      return []
    }
    case 'SetRecipeEnabled': {
      world.outlet.menu[command.recipeId].enabled = command.enabled
      return []
    }
    case 'BuyIngredient': {
      const def = INGREDIENTS[command.ingredientId]
      const cost = money(world.market.packPrices[command.ingredientId] * command.packs)
      world.company.cash = money(world.company.cash - cost)
      world.outlet.inventory[command.ingredientId] += def.packSize * command.packs
      world.today.purchases = money(world.today.purchases + cost)
      return []
    }
    case 'OpenShop': {
      world.time.phase = 'service'
      world.time.minuteOfDay = TIME_BALANCE.openMinute
      buildVisitPlan(world)
      return [{ type: 'PhaseChanged', day: world.time.day, phase: 'service' }]
    }
    case 'CloseDay': {
      const completedDay = world.time.day
      world.company.lifetime.daysCompleted += 1
      world.time.day += 1
      world.time.phase = 'morning'
      world.time.minuteOfDay = TIME_BALANCE.openMinute
      world.today = emptyToday()
      rollNewDay(world)
      return [
        { type: 'DayCompleted', day: completedDay },
        { type: 'PhaseChanged', day: world.time.day, phase: 'morning' },
      ]
    }
  }
}
