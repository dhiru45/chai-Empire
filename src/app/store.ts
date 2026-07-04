import { create } from 'zustand'
import type { HudSnapshot } from '../sim/selectors/hud'
import type { PlanningView } from '../sim/selectors/planning'
import type { ServiceView } from '../sim/selectors/service'
import type { EveningView } from '../sim/selectors/evening'

/**
 * UI-only state. The sim World never lives here — the GameController pushes
 * selector view-models after commands and on a low-rate tick. Screen routing
 * stays out of the save file (a lesson from the prototype audit).
 */
export type Screen = 'menu' | 'game' | 'legacy'

export interface UiState {
  screen: Screen
  hasSave: boolean
  booted: boolean
  hud: HudSnapshot | null
  planning: PlanningView | null
  service: ServiceView | null
  evening: EveningView | null
  speed: 1 | 4
  toast: string | null
  levelUp: number | null
}

export const useUiStore = create<UiState>(() => ({
  screen: 'menu',
  hasSave: false,
  booted: false,
  hud: null,
  planning: null,
  service: null,
  evening: null,
  speed: 1,
  toast: null,
  levelUp: null,
}))
