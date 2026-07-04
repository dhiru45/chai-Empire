import { CUSTOMERS } from '../../content/customers'
import { RECIPES, type RecipeId } from '../../content/recipes'
import type { DayLedger, World } from '../core/world'

/** Evening review: the ledger plus the human side of the day. */
export interface EveningView {
  ledger: DayLedger | null
  cash: number
  soldLines: Array<{ recipeId: RecipeId; name: string; emoji: string; count: number }>
  /** Best-loyalty roster members — the regulars the player is earning. */
  topRegulars: Array<{ name: string; occupation: string; loyalty: number; visits: number }>
}

export function selectEvening(world: World): EveningView {
  const ledger = world.history.lastLedger
  const soldLines = ledger
    ? (Object.entries(ledger.soldByRecipe) as Array<[RecipeId, number]>)
        .filter(([, n]) => n > 0)
        .sort((a, b) => b[1] - a[1])
        .map(([id, count]) => ({
          recipeId: id,
          name: RECIPES[id].name,
          emoji: RECIPES[id].emoji,
          count,
        }))
    : []
  const topRegulars = CUSTOMERS.map((def) => ({ def, state: world.customers[def.id] }))
    .filter((x) => x.state && x.state.visits > 0)
    .sort((a, b) => b.state!.loyalty - a.state!.loyalty)
    .slice(0, 3)
    .map(({ def, state }) => ({
      name: def.name,
      occupation: def.occupation,
      loyalty: Math.round(state!.loyalty),
      visits: state!.visits,
    }))
  return { ledger, cash: world.company.cash, soldLines, topRegulars }
}
