import { QUESTS } from '../../content/quests'
import type { World } from '../core/world'

export interface QuestView {
  id: string
  title: string
  description: string
  progress: number
  target: number
  completed: boolean
  rewardCash: number
  rewardXp: number
}

export function selectQuests(world: World): QuestView[] {
  return QUESTS.map((def) => {
    const runtime = world.quests[def.id]
    return {
      id: def.id,
      title: def.title,
      description: def.description,
      progress: Math.min(def.target, runtime?.progress ?? 0),
      target: def.target,
      completed: runtime?.completed ?? false,
      rewardCash: def.rewardCash,
      rewardXp: def.rewardXp,
    }
  }).sort((a, b) => Number(a.completed) - Number(b.completed))
}
