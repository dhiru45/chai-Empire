import type { RecipeId } from '../../content/recipes'
import type { SupplierId } from '../../content/suppliers'
import type { Command } from './commands'
import type { DayPhase } from './time'
import type { LostReason } from './world'

/**
 * SimEvents are the simulation's outbound channel: presentation consumes them
 * for VFX/audio/toasts, analytics logs them, and tests assert on them. They
 * are serializable facts about what happened — never instructions to the sim.
 */
export type SimEvent =
  | { type: 'PhaseChanged'; day: number; phase: DayPhase }
  | { type: 'DayCompleted'; day: number }
  | { type: 'CommandRejected'; command: Command; reason: string }
  | { type: 'CustomerArrived'; customerId: string; recipeId: RecipeId }
  | { type: 'CustomerServed'; customerId: string; recipeId: RecipeId; price: number; satisfaction: number }
  | { type: 'CustomerLeft'; customerId: string; reason: LostReason }
  | { type: 'LevelUp'; level: number }
  | { type: 'StaffHired'; candidateId: string }
  | { type: 'StaffResigned'; staffId: string; name: string }
  | { type: 'EquipmentJammed' }
  | { type: 'SupplierDealBroken'; supplierId: SupplierId }
  | { type: 'SupplierDealCompleted'; supplierId: SupplierId }
  | { type: 'QuestCompleted'; questId: string }
  | { type: 'StoryAdvanced'; storyId: string; stage: number; completed: boolean }
  | { type: 'TierUpgraded'; tier: number }
