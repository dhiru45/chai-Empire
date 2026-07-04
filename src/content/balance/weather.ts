import { z } from 'zod'

/**
 * Daily weather. Rolled once per day; the morning newspaper forecast is
 * accurate at Tier 0 (forecast uncertainty is a later-tier wrinkle).
 * Rain sells chai; heatwaves don't.
 */
export const WEATHER_KINDS = ['sunny', 'cloudy', 'rain', 'heatwave'] as const
export type WeatherKind = (typeof WEATHER_KINDS)[number]

const WeatherDefSchema = z.object({
  kind: z.enum(WEATHER_KINDS),
  label: z.string().min(1),
  emoji: z.string().min(1),
  /** Relative roll weight. */
  weight: z.number().positive(),
  /** Multiplier on every customer's visit probability. */
  demandMult: z.number().positive(),
})

export type WeatherDef = z.infer<typeof WeatherDefSchema>

export const WEATHER_TABLE: Record<WeatherKind, WeatherDef> = {
  sunny: WeatherDefSchema.parse({
    kind: 'sunny',
    label: 'Sunny',
    emoji: '☀️',
    weight: 4,
    demandMult: 1.0,
  }),
  cloudy: WeatherDefSchema.parse({
    kind: 'cloudy',
    label: 'Cloudy',
    emoji: '☁️',
    weight: 3,
    demandMult: 1.1,
  }),
  rain: WeatherDefSchema.parse({
    kind: 'rain',
    label: 'Rain',
    emoji: '🌧️',
    weight: 2,
    demandMult: 1.35,
  }),
  heatwave: WeatherDefSchema.parse({
    kind: 'heatwave',
    label: 'Heatwave',
    emoji: '🥵',
    weight: 1,
    demandMult: 0.75,
  }),
}
