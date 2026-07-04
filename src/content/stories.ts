import { z } from 'zod'

/**
 * Regulars' story arcs (GDD §7): small multi-day narratives that only
 * advance when the named customer is served well, on a new day each time —
 * a slow-burn reward for consistent quality rather than a single serve.
 */
export const STORY_IDS = ['meena_exams', 'harish_retirement'] as const
export type StoryId = (typeof STORY_IDS)[number]

const StoryDefSchema = z.object({
  id: z.enum(STORY_IDS),
  customerId: z.string().min(1),
  title: z.string().min(1),
  /** One narrative beat per stage; the story completes after the last one. */
  beats: z.array(z.string().min(1)).min(2),
  /** Satisfaction (0–1) required on the serve that advances a stage. */
  satisfactionThreshold: z.number().min(0).max(1),
  finalReward: z.object({ cash: z.number().min(0), xp: z.number().min(0) }),
})

export type StoryDef = z.infer<typeof StoryDefSchema>

export const STORIES: Record<StoryId, StoryDef> = {
  meena_exams: StoryDefSchema.parse({
    id: 'meena_exams',
    customerId: 'meena',
    title: "Meena's Exams",
    beats: [
      'Meena mentions her students have board exams coming up — she\'s grading papers till midnight most days.',
      'Meena looks exhausted but grateful. "Your adrak chai is the only thing keeping me awake through these stacks."',
      'Meena beams: her class posted the district\'s best results. "I owe you a cup of my own, one day."',
    ],
    satisfactionThreshold: 0.65,
    finalReward: { cash: 150, xp: 70 },
  }),
  harish_retirement: StoryDefSchema.parse({
    id: 'harish_retirement',
    customerId: 'harish',
    title: "Harish's Retirement",
    beats: [
      'Harish, the retired postmaster, has taken to spending his whole afternoon at your counter. "Better company than my empty house," he jokes.',
      'Harish brings an old photo of the street from thirty years ago. "Every generation needs its chai wala," he says.',
      'Harish quietly leaves a folded ₹500 note under his saucer with a note: "For the next thirty years."',
    ],
    satisfactionThreshold: 0.6,
    finalReward: { cash: 100, xp: 60 },
  }),
}
