import { STAFF_BALANCE, STAFF_CANDIDATE_NAMES, STAFF_TRAITS, type StaffTrait } from '../../content/balance/staff'
import type { SimEvent } from '../core/events'
import { money } from '../core/money'
import { Rng } from '../core/rng'
import type { StaffState, World } from '../core/world'

function rollTraits(rng: Rng): [StaffTrait, StaffTrait] {
  const pool = [...STAFF_TRAITS]
  const first = pool.splice(rng.int(0, pool.length - 1), 1)[0]!
  const second = pool.splice(rng.int(0, pool.length - 1), 1)[0]!
  return [first, second]
}

function rollCandidate(rng: Rng, day: number): StaffState {
  const name = rng.pick(STAFF_CANDIDATE_NAMES)
  const stat = () => rng.int(STAFF_BALANCE.statMin, STAFF_BALANCE.statMax)
  const skill = stat()
  const speed = stat()
  const charm = stat()
  const stamina = stat()
  const wage = money(
    STAFF_BALANCE.wageBase + STAFF_BALANCE.wageStatFactor * (skill + speed + charm + stamina),
  )
  return {
    id: `staff_${day}_${Math.floor(rng.float() * 1e9).toString(36)}`,
    name,
    traits: rollTraits(rng),
    skill,
    speed,
    charm,
    stamina,
    wage,
    mood: 70,
    fatigue: 0,
    hiredDay: -1,
  }
}

/** Refreshes the hiring pool. Called on demand from the morning panel. */
export function rollCandidates(world: World): void {
  const rng = new Rng(world.rng.staff)
  world.candidates = Array.from({ length: STAFF_BALANCE.candidatePoolSize }, () =>
    rollCandidate(rng, world.time.day),
  )
  world.rng.staff = rng.state
}

export function hireCandidate(world: World, candidateId: string): boolean {
  const idx = world.candidates.findIndex((c) => c.id === candidateId)
  if (idx === -1) return false
  const [hired] = world.candidates.splice(idx, 1)
  world.staff[hired!.id] = { ...hired!, hiredDay: world.time.day, mood: 70, fatigue: 0 }
  world.candidates = []
  return true
}

/** The single staff member working the counter, if any (Tier 0/1: one station). */
export function activeStaff(world: World): StaffState | null {
  const ids = Object.keys(world.staff)
  return ids.length > 0 ? world.staff[ids[0]!]! : null
}

/**
 * Wages, fatigue recovery, mood drift, and resignation risk — runs once per
 * evening. Mood drifts down when fatigue stayed high, up when the day was
 * light; sustained neglect eventually costs you the hire.
 */
export function nightlyStaffUpkeep(world: World): SimEvent[] {
  const events: SimEvent[] = []
  const rng = new Rng(world.rng.staff)
  for (const id of Object.keys(world.staff)) {
    const s = world.staff[id]!
    world.company.cash = money(world.company.cash - s.wage)
    world.today.wagesPaid = money(world.today.wagesPaid + s.wage)

    const wasOverworked = s.fatigue >= STAFF_BALANCE.mistakeFatigueThreshold
    s.fatigue = Math.max(0, s.fatigue - STAFF_BALANCE.fatigueRecoveryPerNight)
    const moodTarget = wasOverworked ? -1 : 1
    s.mood = Math.max(
      0,
      Math.min(100, s.mood + moodTarget * STAFF_BALANCE.moodDriftPerNight),
    )

    if (
      s.mood <= STAFF_BALANCE.resignationMoodThreshold &&
      rng.chance(STAFF_BALANCE.resignationChancePerNight)
    ) {
      delete world.staff[id]
      events.push({ type: 'StaffResigned', staffId: id, name: s.name })
    }
  }
  world.rng.staff = rng.state
  return events
}
