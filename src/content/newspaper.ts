import type { WeatherKind } from './balance/weather'

/**
 * Headline pools for the morning paper ("Nashik Street Gazette"). Flavor
 * only at M1 — later tiers attach real market events to headlines.
 */
export const MASTHEAD = 'Nashik Street Gazette'

export const HEADLINES: Record<WeatherKind | 'general', string[]> = {
  sunny: [
    'Clear skies over the old market today',
    'Pleasant morning expected; streets busy early',
    'Sun out, spirits up in the bazaar',
  ],
  cloudy: [
    'Grey skies keep the streets cool',
    'Overcast day ahead — perfect chai weather, some say',
    'Clouds gather but no rain promised',
  ],
  rain: [
    'Monsoon showers expected through the day',
    'Rain returns! Umbrella sellers rejoice',
    'Wet streets ahead — hot drinks in demand',
  ],
  heatwave: [
    'Heatwave alert: mercury to cross 41°C',
    'Scorching day ahead; doctors advise staying indoors',
    'Loo winds expected — streets may empty by noon',
  ],
  general: [
    'Municipal council debates new street lights',
    'Local cricket league enters knockout stage',
    'Railway station repainting enters second week',
    'School exams begin across the district',
    'New bus route connects old market to IT park',
  ],
}
