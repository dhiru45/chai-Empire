import { z } from 'zod'

/**
 * Time pacing for the business-day loop. All sim math uses sim-minutes;
 * the render layer maps sim-minutes to real seconds via simMinutesPerTick.
 */
const TimeBalanceSchema = z
  .object({
    /** Fixed simulation timestep in milliseconds of real time. */
    tickMs: z.number().int().positive(),
    /** Minute-of-day the shop opens (service phase starts here). */
    openMinute: z.number().int().min(0).max(1439),
    /** Minute-of-day the shop closes (service phase ends here). */
    closeMinute: z.number().int().min(1).max(1440),
    /** Sim-minutes that pass per tick during the service phase. */
    simMinutesPerTick: z.number().positive(),
    /** Multiplier applied to simMinutesPerTick when the player fast-forwards. */
    fastForwardMult: z.number().min(1),
    /** Maximum business days simulated from time spent offline. */
    offlineDayCap: z.number().int().min(0),
  })
  .refine((t) => t.closeMinute > t.openMinute, {
    message: 'closeMinute must be after openMinute',
  })

export type TimeBalance = z.infer<typeof TimeBalanceSchema>

export const TIME_BALANCE: TimeBalance = TimeBalanceSchema.parse({
  tickMs: 250,
  openMinute: 6 * 60, // 06:00 — chai starts early
  closeMinute: 21 * 60, // 21:00
  // 900 service minutes / 0.75 min per 250ms tick = 1200 ticks ≈ 5 real minutes per day.
  simMinutesPerTick: 0.75,
  fastForwardMult: 4,
  offlineDayCap: 8,
})
