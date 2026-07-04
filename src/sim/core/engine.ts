import { TIME_BALANCE } from '../../content/balance/time'
import { tickCustomers } from '../systems/customerSystem'
import { finalizeDay } from '../systems/eveningSystem'
import { evaluateQuests } from '../systems/missionSystem'
import { tickService } from '../systems/serviceSystem'
import { tickTime } from '../systems/timeSystem'
import { applyCommand, validateCommand, type Command } from './commands'
import type { SimEvent } from './events'
import type { World } from './world'

/**
 * The Simulation owns a World and advances it with a fixed timestep.
 *
 * - Rendering calls advance(frameDtMs) each frame; ticks fire at TICK_MS
 *   boundaries regardless of frame rate.
 * - Commands are queued and drained at the next tick boundary, so a session
 *   is fully described by (saveSeed, command log) — the determinism contract.
 * - `world` is private; UI reads via snapshot() (a structural copy) or
 *   select() (read-only view for hot paths like the 3D scene) and mutates
 *   only via submit(). The sim never touches the DOM, wall clock, or
 *   Math.random().
 *
 * System order per tick (fixed, documented):
 *   commands → time → customers (arrivals/patience) → service → [evening
 *   finalize once when the clock hits closing time] → quest evaluation.
 */
export class Simulation {
  private world: World
  private accumulatorMs = 0
  private queue: Command[] = []

  constructor(world: World) {
    this.world = world
  }

  /** Immutable copy for UI state/persistence. */
  snapshot(): World {
    return structuredClone(this.world)
  }

  /**
   * Zero-copy read for per-frame consumers (3D scene). The selector must
   * treat the world as deeply read-only and must not retain references.
   */
  select<T>(selector: (world: Readonly<World>) => T): T {
    return selector(this.world)
  }

  /** Queue a command; it applies (or is rejected) at the next tick boundary. */
  submit(command: Command): void {
    this.queue.push(command)
  }

  /**
   * Advance by real elapsed milliseconds. Returns all SimEvents produced.
   * During morning/evening, ticks still drain commands but time is frozen.
   */
  advance(dtMs: number): SimEvent[] {
    if (!(dtMs >= 0) || !Number.isFinite(dtMs)) return []
    const events: SimEvent[] = []
    this.accumulatorMs += dtMs
    while (this.accumulatorMs >= TIME_BALANCE.tickMs) {
      this.accumulatorMs -= TIME_BALANCE.tickMs
      events.push(...this.step())
    }
    return events
  }

  /**
   * Run service to closing time without waiting for real time — used by
   * fast-forward, offline day simulation, and headless tests. Same code path
   * as live play, so accelerated results can never diverge from played ones.
   */
  fastForwardToEvening(): SimEvent[] {
    const events: SimEvent[] = []
    let guard = 0
    const maxTicks =
      Math.ceil(
        (TIME_BALANCE.closeMinute - TIME_BALANCE.openMinute) / TIME_BALANCE.simMinutesPerTick,
      ) + 8
    while (this.world.time.phase === 'service') {
      events.push(...this.step())
      if (++guard > maxTicks) {
        throw new Error('fastForwardToEvening: service phase failed to end (system bug)')
      }
    }
    return events
  }

  private step(): SimEvent[] {
    const events: SimEvent[] = []
    // 1. Drain queued commands.
    const commands = this.queue
    this.queue = []
    for (const command of commands) {
      const reason = validateCommand(this.world, command)
      if (reason !== null) {
        events.push({ type: 'CommandRejected', command, reason })
      } else {
        events.push(...applyCommand(this.world, command))
      }
    }
    // 2. Run systems in documented order.
    const timeEvents = tickTime(this.world)
    events.push(...timeEvents)
    if (this.world.time.phase === 'service') {
      events.push(...tickCustomers(this.world))
      events.push(...tickService(this.world))
    }
    // 3. Quest progress is derived from World facts — cheap to recheck every
    //    tick. Runs BEFORE finalize so reward cash is on the books before the
    //    evening ledger snapshots the cash position (finalize re-evaluates
    //    for quests satisfied only by day-end numbers).
    events.push(...evaluateQuests(this.world))
    // 4. Close-of-service bookkeeping, exactly once per day.
    if (timeEvents.some((e) => e.type === 'PhaseChanged' && e.phase === 'evening')) {
      events.push(...finalizeDay(this.world))
    }
    return events
  }
}
