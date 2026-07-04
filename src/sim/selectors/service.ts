import { CUSTOMERS_BY_ID } from '../../content/customers'
import { RECIPES } from '../../content/recipes'
import type { WeatherKind } from '../../content/balance/weather'
import type { DayPhase } from '../core/time'
import type { World } from '../core/world'

/** Live stats strip shown during the service phase. */
export interface ServiceView {
  served: number
  lostTotal: number
  revenue: number
  queueLength: number
  visitorsPlanned: number
  visitorsArrived: number
}

export function selectService(world: World): ServiceView {
  const t = world.today
  return {
    served: t.served,
    lostTotal: t.lost.price + t.lost.full + t.lost.patience + t.lost.stock,
    revenue: t.revenue,
    queueLength: world.outlet.queue.length,
    visitorsPlanned: t.plannedVisits.length,
    visitorsArrived: t.nextVisitIdx,
  }
}

/**
 * What the 3D scene needs each frame: who is in the queue (stable order =
 * queue slots) and the environment mood. Read via Simulation.select() —
 * cheap enough for 60 fps.
 */
export interface SceneModel {
  phase: DayPhase
  minuteOfDay: number
  weather: WeatherKind
  queue: Array<{ customerId: string; name: string; recipeEmoji: string }>
}

export function selectScene(world: Readonly<World>): SceneModel {
  return {
    phase: world.time.phase,
    minuteOfDay: world.time.minuteOfDay,
    weather: world.market.weather,
    queue: world.outlet.queue.map((q) => ({
      customerId: q.customerId,
      name: CUSTOMERS_BY_ID.get(q.customerId)?.name ?? '?',
      recipeEmoji: RECIPES[q.recipeId].emoji,
    })),
  }
}
