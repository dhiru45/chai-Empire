import { TIME_BALANCE } from '../../content/balance/time'
import type { SimEvent } from '../core/events'
import type { World } from '../core/world'

/**
 * Advances the clock during the service phase. Morning and evening are
 * command-gated (player thinking time is free), so this system is a no-op
 * outside 'service'. When the closing minute is reached the day rolls into
 * the evening review and waits for a CloseDay command.
 */
export function tickTime(world: World): SimEvent[] {
  if (world.time.phase !== 'service') return []
  world.time.tick += 1
  world.time.minuteOfDay += TIME_BALANCE.simMinutesPerTick
  if (world.time.minuteOfDay >= TIME_BALANCE.closeMinute) {
    world.time.minuteOfDay = TIME_BALANCE.closeMinute
    world.time.phase = 'evening'
    return [{ type: 'PhaseChanged', day: world.time.day, phase: 'evening' }]
  }
  return []
}
