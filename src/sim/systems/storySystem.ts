import { STORIES, STORY_IDS } from '../../content/stories'
import type { SimEvent } from '../core/events'
import { money } from '../core/money'
import type { World } from '../core/world'

/**
 * Called after a customer is served. Advances the matching story by one beat
 * if satisfaction cleared the bar and the story hasn't already moved today
 * — a slow-burn reward for consistently good service, not a single lucky cup.
 */
export function advanceStoryOnServe(
  world: World,
  customerId: string,
  satisfaction: number,
): SimEvent[] {
  const events: SimEvent[] = []
  for (const id of STORY_IDS) {
    const def = STORIES[id]
    if (def.customerId !== customerId) continue
    const state = world.stories[id]
    if (state.completed || state.lastAdvancedDay === world.time.day) continue
    if (satisfaction < def.satisfactionThreshold) continue

    state.stage += 1
    state.lastAdvancedDay = world.time.day
    const isFinal = state.stage >= def.beats.length
    if (isFinal) {
      state.completed = true
      world.company.cash = money(world.company.cash + def.finalReward.cash)
      world.today.rewards = money(world.today.rewards + def.finalReward.cash)
      world.player.xp += def.finalReward.xp
    }
    events.push({ type: 'StoryAdvanced', storyId: id, stage: state.stage, completed: isFinal })
  }
  return events
}
