import { WEATHER_TABLE } from '../../content/balance/weather'
import { xpForLevel } from '../../content/balance/economy'
import { formatClock, type DayPhase } from '../core/time'
import type { World } from '../core/world'

/**
 * View models for the presentation layer. UI code subscribes to selector
 * output, never to the World itself — this is the read-side contract that
 * keeps rendering decoupled from simulation shape changes.
 */
export interface HudSnapshot {
  day: number
  phase: DayPhase
  clock: string
  cash: number
  level: number
  xp: number
  xpForNext: number
  companyName: string
  weatherEmoji: string
  weatherLabel: string
}

export function selectHud(world: World): HudSnapshot {
  const weather = WEATHER_TABLE[world.market.weather]
  return {
    day: world.time.day,
    phase: world.time.phase,
    clock: formatClock(world.time.minuteOfDay),
    cash: world.company.cash,
    level: world.player.level,
    xp: world.player.xp,
    xpForNext: xpForLevel(world.player.level),
    companyName: world.company.name,
    weatherEmoji: weather.emoji,
    weatherLabel: weather.label,
  }
}
