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
  equipmentCondition: number
  jammed: boolean
  staffed: boolean
  /** Front of the queue — the cup being brewed right now. */
  nowServing: { name: string; recipeEmoji: string } | null
}

export function selectService(world: World): ServiceView {
  const t = world.today
  const front = world.outlet.queue[0]
  return {
    served: t.served,
    lostTotal: t.lost.price + t.lost.full + t.lost.patience + t.lost.stock + t.lost.mistake,
    revenue: t.revenue,
    queueLength: world.outlet.queue.length,
    visitorsPlanned: t.plannedVisits.length,
    visitorsArrived: t.nextVisitIdx,
    equipmentCondition: Math.round(world.outlet.equipmentCondition),
    jammed: world.outlet.jamTicksRemaining > 0,
    staffed: Object.keys(world.staff).length > 0,
    nowServing: front
      ? {
          name: CUSTOMERS_BY_ID.get(front.customerId)?.name ?? '?',
          recipeEmoji: RECIPES[front.recipeId].emoji,
        }
      : null,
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
  tier: 0 | 1
  staffed: boolean
  queue: Array<{ customerId: string; name: string; recipeEmoji: string }>
}

export function selectScene(world: Readonly<World>): SceneModel {
  return {
    phase: world.time.phase,
    minuteOfDay: world.time.minuteOfDay,
    weather: world.market.weather,
    tier: world.company.tier,
    staffed: Object.keys(world.staff).length > 0,
    queue: world.outlet.queue.map((q) => ({
      customerId: q.customerId,
      name: CUSTOMERS_BY_ID.get(q.customerId)?.name ?? '?',
      recipeEmoji: RECIPES[q.recipeId].emoji,
    })),
  }
}
