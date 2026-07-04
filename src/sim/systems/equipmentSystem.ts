import { EQUIPMENT_BALANCE } from '../../content/balance/equipment'
import type { Rng } from '../core/rng'
import type { World } from '../core/world'

export function degradeEquipment(world: World): void {
  world.outlet.equipmentCondition = Math.max(
    0,
    world.outlet.equipmentCondition - EQUIPMENT_BALANCE.conditionPerCup,
  )
}

/** Returns true if brewing jams this cup (caller starts the jam cooldown). */
export function rollJam(world: World, rng: Rng): boolean {
  if (world.outlet.equipmentCondition >= EQUIPMENT_BALANCE.jamThreshold) return false
  return rng.chance(EQUIPMENT_BALANCE.jamChance)
}

export function repairEquipment(world: World): void {
  world.outlet.equipmentCondition = EQUIPMENT_BALANCE.repairRestore
}
