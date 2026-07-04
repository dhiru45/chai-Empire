import { z } from 'zod'

/**
 * Staff tuning. A hired employee replaces the player as the brewer: their
 * skill/speed/stamina drive service throughput and quality, and their mood
 * drifts with the workload you hand them. Traits are flavor + one small
 * mechanical nudge (see systems/staffSystem.ts).
 */
const StaffBalanceSchema = z.object({
  /** Candidates offered when the player opens hiring (Tier 1+). */
  candidatePoolSize: z.number().int().positive(),
  /** Stat rolls are int in [statMin, statMax]. */
  statMin: z.number().int().min(0),
  statMax: z.number().int().min(0),
  /** Daily wage = wageBase + wageStatFactor · (skill + speed + charm + stamina). */
  wageBase: z.number().min(0),
  wageStatFactor: z.number().min(0),
  /** Serving fatigues the staff member; fatigue recovers overnight. */
  fatiguePerCup: z.number().min(0),
  fatigueRecoveryPerNight: z.number().min(0),
  /** Mood drifts toward a target set by fatigue and wage fairness each night. */
  moodDriftPerNight: z.number().min(0),
  /** Below this mood, resignation risk begins to roll each night. */
  resignationMoodThreshold: z.number().min(0).max(100),
  resignationChancePerNight: z.number().min(0).max(1),
  /** High fatigue raises the chance a cup is wasted (wrong order, spill). */
  mistakeFatigueThreshold: z.number().min(0).max(100),
  mistakeChance: z.number().min(0).max(1),
  /** Service ticks per cup at skill 0 / 100 — staff speed interpolates between. */
  ticksPerCupAtMinSkill: z.number().int().positive(),
  ticksPerCupAtMaxSkill: z.number().int().positive(),
})

export type StaffBalance = z.infer<typeof StaffBalanceSchema>

export const STAFF_BALANCE: StaffBalance = StaffBalanceSchema.parse({
  candidatePoolSize: 3,
  statMin: 20,
  statMax: 90,
  wageBase: 40,
  wageStatFactor: 0.35,
  fatiguePerCup: 3,
  fatigueRecoveryPerNight: 100,
  moodDriftPerNight: 6,
  resignationMoodThreshold: 25,
  resignationChancePerNight: 0.12,
  mistakeFatigueThreshold: 70,
  mistakeChance: 0.15,
  ticksPerCupAtMinSkill: 5,
  ticksPerCupAtMaxSkill: 2,
})

export const STAFF_TRAITS = [
  'cheerful',
  'meticulous',
  'chatty',
  'quick-tempered',
  'sleepy',
  'ambitious',
  'frugal',
  'clumsy',
] as const
export type StaffTrait = (typeof STAFF_TRAITS)[number]

export const STAFF_CANDIDATE_NAMES = [
  'Kiran',
  'Manoj',
  'Shalini',
  'Yusuf',
  'Bhavna',
  'Ravi',
  'Neelam',
  'Ashok',
  'Farida',
  'Om Prakash',
] as const
