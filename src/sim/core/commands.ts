import { TIME_BALANCE } from '../../content/balance/time'
import { EQUIPMENT_BALANCE } from '../../content/balance/equipment'
import { TIER_BALANCE } from '../../content/balance/tier'
import { DECISIONS } from '../../content/decisions'
import { INGREDIENTS, type IngredientId } from '../../content/ingredients'
import { RECIPES, type RecipeId } from '../../content/recipes'
import { SUPPLIER_IDS, type SupplierId } from '../../content/suppliers'
import { resolveDecision } from '../systems/decisionSystem'
import { repairEquipment } from '../systems/equipmentSystem'
import { buildVisitPlan, rollNewDay } from '../systems/marketSystem'
import { hireCandidate, rollCandidates } from '../systems/staffSystem'
import { acceptDeal, declineDeal, effectivePackPrice, registerPurchase } from '../systems/supplierSystem'
import type { SimEvent } from './events'
import { money } from './money'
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
  | { type: 'HireStaff'; candidateId: string }
  | { type: 'RefreshCandidates' }
  | { type: 'UpgradeToStall' }
  | { type: 'RepairEquipment' }
  | { type: 'ResolveDecision'; optionIndex: number }
  | { type: 'RespondSupplierDeal'; supplierId: SupplierId; accept: boolean }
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
      const cost = money(effectivePackPrice(world, command.ingredientId) * command.packs)
      if (cost > world.company.cash) return 'not enough cash'
      return null
    }
    case 'HireStaff': {
      if (phase !== 'morning') return 'hiring only happens in the morning'
      if (world.company.tier < 1) return 'upgrade to a stall before hiring staff'
      if (Object.keys(world.staff).length > 0) return 'you already have a staff member on the counter'
      if (!world.candidates.some((c) => c.id === command.candidateId)) return 'that candidate is no longer available'
      return null
    }
    case 'RefreshCandidates': {
      if (phase !== 'morning') return 'hiring only happens in the morning'
      if (world.company.tier < 1) return 'upgrade to a stall before hiring staff'
      if (Object.keys(world.staff).length > 0) return 'you already have a staff member on the counter'
      return null
    }
    case 'UpgradeToStall': {
      if (phase !== 'morning') return 'upgrades happen in the morning'
      if (world.company.tier >= 1) return 'already upgraded'
      if (world.company.lifetime.customersServed < TIER_BALANCE.stallUnlockServed) {
        return `serve ${TIER_BALANCE.stallUnlockServed} customers to earn this upgrade`
      }
      if (world.company.cash < TIER_BALANCE.stallUpgradeCost) return 'not enough cash'
      return null
    }
    case 'RepairEquipment': {
      if (phase !== 'morning') return 'repairs happen in the morning'
      if (world.outlet.equipmentCondition >= 100) return 'the kettle is already in top condition'
      if (world.company.cash < EQUIPMENT_BALANCE.repairCost) return 'not enough cash'
      return null
    }
    case 'ResolveDecision': {
      if (phase !== 'morning') return 'decisions are made in the morning'
      if (!world.pendingDecision) return 'there is no pending decision'
      const def = DECISIONS[world.pendingDecision.id]
      if (!def.options[command.optionIndex]) return 'not a valid option'
      return null
    }
    case 'RespondSupplierDeal': {
      if (phase !== 'morning') return 'supplier deals are settled in the morning'
      if (!SUPPLIER_IDS.includes(command.supplierId)) return 'unknown supplier'
      if (!world.suppliers[command.supplierId].offerPending) return 'no deal is on offer'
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
      const cost = money(effectivePackPrice(world, command.ingredientId) * command.packs)
      world.company.cash = money(world.company.cash - cost)
      world.outlet.inventory[command.ingredientId] += def.packSize * command.packs
      world.today.purchases = money(world.today.purchases + cost)
      world.today.packsBoughtByIngredient[command.ingredientId] += command.packs
      registerPurchase(world, command.ingredientId, command.packs)
      return []
    }
    case 'HireStaff': {
      hireCandidate(world, command.candidateId)
      return [{ type: 'StaffHired', candidateId: command.candidateId }]
    }
    case 'RefreshCandidates': {
      rollCandidates(world)
      return []
    }
    case 'UpgradeToStall': {
      world.company.cash = money(world.company.cash - TIER_BALANCE.stallUpgradeCost)
      world.today.upgradeSpend = money(world.today.upgradeSpend + TIER_BALANCE.stallUpgradeCost)
      world.company.tier = 1
      rollCandidates(world)
      return [{ type: 'TierUpgraded', tier: 1 }]
    }
    case 'RepairEquipment': {
      world.company.cash = money(world.company.cash - EQUIPMENT_BALANCE.repairCost)
      world.today.repairs = money(world.today.repairs + EQUIPMENT_BALANCE.repairCost)
      repairEquipment(world)
      return []
    }
    case 'ResolveDecision': {
      resolveDecision(world, command.optionIndex)
      return []
    }
    case 'RespondSupplierDeal': {
      if (command.accept) acceptDeal(world, command.supplierId)
      else declineDeal(world, command.supplierId)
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
      world.today = { ...emptyToday(), cashAtDayStart: world.company.cash }
      rollNewDay(world)
      return [
        { type: 'DayCompleted', day: completedDay },
        { type: 'PhaseChanged', day: world.time.day, phase: 'morning' },
      ]
    }
  }
}
