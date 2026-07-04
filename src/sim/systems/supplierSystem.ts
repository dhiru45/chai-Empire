import type { IngredientId } from '../../content/ingredients'
import { SUPPLIER_IDS, SUPPLIERS, supplierForIngredient } from '../../content/suppliers'
import type { SimEvent } from '../core/events'
import { Rng } from '../core/rng'
import type { World } from '../core/world'

/** Fixed roll chance for a deal offer once a supplier clears its trust bar. */
const DEAL_OFFER_CHANCE = 0.25

function clampTrust(v: number): number {
  return Math.max(0, Math.min(100, v))
}

/** Today's effective pack price for an ingredient, after any active deal discount. */
export function effectivePackPrice(world: World, ingredientId: IngredientId): number {
  const base = world.market.packPrices[ingredientId]
  const supplier = supplierForIngredient(ingredientId)
  const state = world.suppliers[supplier.id]
  if (state.deal && state.deal.ingredientId === ingredientId) {
    return base * (1 - state.deal.discountPct)
  }
  return base
}

/** Call after every successful ingredient purchase. */
export function registerPurchase(world: World, ingredientId: IngredientId, packs: number): void {
  const supplier = supplierForIngredient(ingredientId)
  const state = world.suppliers[supplier.id]
  state.trust = clampTrust(state.trust + supplier.trustPerPurchase * packs)
}

/** Rolled each morning for suppliers without an active deal or pending offer. */
export function rollDealOffers(world: World): void {
  const rng = new Rng(world.rng.staff) // reuses the staff stream; no gameplay overlap risk
  for (const id of SUPPLIER_IDS) {
    const def = SUPPLIERS[id]
    const state = world.suppliers[id]
    if (state.deal || state.offerPending) continue
    if (state.trust < def.dealTrustThreshold) continue
    if (rng.chance(DEAL_OFFER_CHANCE)) state.offerPending = true
  }
  world.rng.staff = rng.state
}

export function acceptDeal(world: World, supplierId: (typeof SUPPLIER_IDS)[number]): void {
  const def = SUPPLIERS[supplierId]
  const state = world.suppliers[supplierId]
  if (!state.offerPending) return
  state.offerPending = false
  state.deal = {
    ingredientId: def.ingredients[0]!,
    discountPct: def.dealDiscountPct,
    daysLeft: def.dealDurationDays,
    dailyMinPacks: def.dealDailyMinPacks,
  }
}

export function declineDeal(world: World, supplierId: (typeof SUPPLIER_IDS)[number]): void {
  world.suppliers[supplierId].offerPending = false
}

/**
 * End-of-day settlement: honoring today's commitment advances the deal
 * (and grows trust on completion); missing it breaks the deal immediately
 * at a real trust cost — a bulk contract is a promise, not a discount coupon.
 */
export function settleDeals(world: World): SimEvent[] {
  const events: SimEvent[] = []
  for (const id of SUPPLIER_IDS) {
    const def = SUPPLIERS[id]
    const state = world.suppliers[id]
    if (!state.deal) continue
    const bought = world.today.packsBoughtByIngredient[state.deal.ingredientId] ?? 0
    if (bought < state.deal.dailyMinPacks) {
      state.trust = clampTrust(state.trust + def.dealBreakTrust)
      state.deal = null
      events.push({ type: 'SupplierDealBroken', supplierId: id })
      continue
    }
    state.deal.daysLeft -= 1
    if (state.deal.daysLeft <= 0) {
      state.trust = clampTrust(state.trust + def.dealCompleteTrust)
      state.deal = null
      events.push({ type: 'SupplierDealCompleted', supplierId: id })
    }
  }
  return events
}
