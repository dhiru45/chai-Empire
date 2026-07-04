import { TIME_BALANCE } from '../../content/balance/time'

/**
 * Simulation time. The sim never reads the wall clock — real elapsed time is
 * fed in through Simulation.advance(dtMs) and converted here.
 *
 * A business day has three phases:
 *  - morning:  planning; time is frozen until the player issues OpenShop.
 *  - service:  minuteOfDay advances each tick from openMinute to closeMinute.
 *  - evening:  review; time is frozen until the player issues CloseDay.
 */
export type DayPhase = 'morning' | 'service' | 'evening'

export interface SimTime {
  /** Business day, starting at 1. */
  day: number
  phase: DayPhase
  /** Minute of the current day, 0–1439. Only advances during 'service'. */
  minuteOfDay: number
  /** Total service ticks elapsed since the save was created. */
  tick: number
}

export function createSimTime(): SimTime {
  return { day: 1, phase: 'morning', minuteOfDay: TIME_BALANCE.openMinute, tick: 0 }
}

/** "06:00" style label for the HUD clock. */
export function formatClock(minuteOfDay: number): string {
  const clamped = Math.max(0, Math.min(1439, Math.floor(minuteOfDay)))
  const h = String(Math.floor(clamped / 60)).padStart(2, '0')
  const m = String(clamped % 60).padStart(2, '0')
  return `${h}:${m}`
}
