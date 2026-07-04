import { TIME_BALANCE } from '../content/balance/time'
import { Simulation } from './core/engine'

export interface OfflineSummary {
  daysSimulated: number
  totalProfit: number
  totalServed: number
}

/**
 * Runs whole business days on autopilot under the plan the player left
 * standing (same menu/prices/staff, no new purchases) — the conservative
 * offline model from TDD §6: `simulateDay` is the same code path as live
 * play and fast-forward, so offline can never diverge from played results.
 * Capped by the caller at TIME_BALANCE.offlineDayCap.
 */
export function runOfflineDays(sim: Simulation, days: number): OfflineSummary {
  if (days <= 0) return { daysSimulated: 0, totalProfit: 0, totalServed: 0 }

  // Resolve whatever phase the save was left in so every offline day starts
  // from a clean morning — mirrors how save migrations always land safely.
  if (sim.select((w) => w.time.phase) === 'service') {
    sim.fastForwardToEvening()
  }
  if (sim.select((w) => w.time.phase) === 'evening') {
    sim.submit({ type: 'CloseDay' })
    sim.advance(TIME_BALANCE.tickMs)
  }

  let totalProfit = 0
  let totalServed = 0
  for (let i = 0; i < days; i++) {
    sim.submit({ type: 'OpenShop' })
    sim.advance(TIME_BALANCE.tickMs)
    sim.fastForwardToEvening()
    const ledger = sim.select((w) => w.history.lastLedger)
    if (ledger) {
      totalProfit += ledger.profit
      totalServed += ledger.served
    }
    sim.submit({ type: 'CloseDay' })
    sim.advance(TIME_BALANCE.tickMs)
  }
  return { daysSimulated: days, totalProfit, totalServed }
}
