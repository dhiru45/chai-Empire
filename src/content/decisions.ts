import { z } from 'zod'

/**
 * Morning dilemma cards — the generalized "health inspector" mechanic from
 * the prototype audit. Each rolls with a flat chance once the previous one
 * has resolved; every option is a real trade-off (GDD §5).
 */
export const DECISION_IDS = [
  'health_inspector',
  'rain_awning',
  'rival_flyers',
  'local_festival',
  'sugar_shortage',
  'regular_referral',
  'municipal_fee',
  'critic_visit',
  'school_fundraiser',
  'power_cut',
] as const
export type DecisionId = (typeof DECISION_IDS)[number]

export type DecisionEffect =
  | { kind: 'cash'; amount: number }
  | { kind: 'reputation'; amount: number }
  | { kind: 'equipmentCondition'; amount: number }
  | { kind: 'staffMood'; amount: number }
  | { kind: 'none' }

export interface DecisionOption {
  label: string
  description: string
  effects: DecisionEffect[]
}

const DecisionEffectSchema: z.ZodType<DecisionEffect> = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('cash'), amount: z.number() }),
  z.object({ kind: z.literal('reputation'), amount: z.number() }),
  z.object({ kind: z.literal('equipmentCondition'), amount: z.number() }),
  z.object({ kind: z.literal('staffMood'), amount: z.number() }),
  z.object({ kind: z.literal('none') }),
])

const DecisionDefSchema = z.object({
  id: z.enum(DECISION_IDS),
  title: z.string().min(1),
  icon: z.string().min(1),
  prompt: z.string().min(1),
  options: z.array(
    z.object({
      label: z.string().min(1),
      description: z.string().min(1),
      effects: z.array(DecisionEffectSchema).min(1),
    }),
  ).min(2).max(3),
  /** Requires at least one hired staff member to appear. */
  requiresStaff: z.boolean().optional(),
})

export type DecisionDef = z.infer<typeof DecisionDefSchema>

export const DECISIONS: Record<DecisionId, DecisionDef> = {
  health_inspector: DecisionDefSchema.parse({
    id: 'health_inspector',
    title: 'Health Inspector',
    icon: '🧑‍⚕️',
    prompt: 'An inspector eyes your kettle and asks for a "convenience fee" of ₹40, or a proper hygiene check.',
    options: [
      { label: 'Pay ₹40', description: 'Quietly hands it over.', effects: [{ kind: 'cash', amount: -40 }] },
      {
        label: 'Insist on the real check',
        description: 'Risky if your equipment is worn.',
        effects: [{ kind: 'reputation', amount: 4 }, { kind: 'equipmentCondition', amount: -10 }],
      },
    ],
  }),
  rain_awning: DecisionDefSchema.parse({
    id: 'rain_awning',
    title: 'Leaky Awning',
    icon: '🌧️',
    prompt: 'Last night\'s rain found a hole in your canopy. Patch it now or risk a soaked queue.',
    options: [
      { label: 'Patch it (₹25)', description: 'Small cost, dry customers.', effects: [{ kind: 'cash', amount: -25 }, { kind: 'reputation', amount: 2 }] },
      { label: 'Leave it', description: 'Save the money, risk complaints.', effects: [{ kind: 'reputation', amount: -3 }] },
    ],
  }),
  rival_flyers: DecisionDefSchema.parse({
    id: 'rival_flyers',
    title: 'Rival Flyers',
    icon: '📄',
    prompt: 'A new stall down the road is papering the street with discount flyers.',
    options: [
      { label: 'Ignore it', description: 'Trust your regulars.', effects: [{ kind: 'none' }] },
      { label: 'Hand out your own flyers (₹30)', description: 'A small reputation bump.', effects: [{ kind: 'cash', amount: -30 }, { kind: 'reputation', amount: 3 }] },
    ],
  }),
  local_festival: DecisionDefSchema.parse({
    id: 'local_festival',
    title: 'Neighborhood Mela',
    icon: '🎉',
    prompt: 'A street fair is setting up nearby. Decorate your cart to join the mood?',
    options: [
      { label: 'Decorate (₹35)', description: 'Festive cart, happier customers today.', effects: [{ kind: 'cash', amount: -35 }, { kind: 'reputation', amount: 5 }] },
      { label: 'Skip it', description: 'Business as usual.', effects: [{ kind: 'none' }] },
    ],
  }),
  sugar_shortage: DecisionDefSchema.parse({
    id: 'sugar_shortage',
    title: 'Sugar Shortage',
    icon: '🍬',
    prompt: 'The wholesale market is short on sugar today; your usual supplier can\'t deliver.',
    options: [
      { label: 'Buy from a street vendor (₹15 extra)', description: 'Covers today, dents the budget.', effects: [{ kind: 'cash', amount: -15 }] },
      { label: 'Go without extra sugar today', description: 'Cups taste a little off.', effects: [{ kind: 'reputation', amount: -2 }] },
    ],
  }),
  regular_referral: DecisionDefSchema.parse({
    id: 'regular_referral',
    title: 'A Regular\'s Favor',
    icon: '🙏',
    prompt: 'One of your regulars offers to tell their coworkers about your cart — for a free cup on the house.',
    options: [
      { label: 'Give the free cup', description: 'Word travels; reputation rises.', effects: [{ kind: 'cash', amount: -10 }, { kind: 'reputation', amount: 4 }] },
      { label: 'Politely decline', description: 'No cost, no buzz.', effects: [{ kind: 'none' }] },
    ],
  }),
  municipal_fee: DecisionDefSchema.parse({
    id: 'municipal_fee',
    title: 'Municipal Notice',
    icon: '🏛️',
    prompt: 'A vendor-registration fee is due. Pay promptly or risk a fine later.',
    options: [
      { label: 'Pay now (₹50)', description: 'Clean paperwork.', effects: [{ kind: 'cash', amount: -50 }] },
      { label: 'Put it off', description: 'A penalty may come due later.', effects: [{ kind: 'reputation', amount: -1 }] },
    ],
  }),
  critic_visit: DecisionDefSchema.parse({
    id: 'critic_visit',
    title: 'Food Critic',
    icon: '📝',
    prompt: 'A local food blogger is at the counter, notebook out.',
    options: [
      { label: 'Serve your best batch', description: 'Slower service today, but if it lands…', effects: [{ kind: 'reputation', amount: 6 }, { kind: 'equipmentCondition', amount: -5 }] },
      { label: 'Serve as usual', description: 'No special treatment.', effects: [{ kind: 'none' }] },
    ],
  }),
  school_fundraiser: DecisionDefSchema.parse({
    id: 'school_fundraiser',
    title: 'School Fundraiser',
    icon: '🏫',
    prompt: 'The local school asks for a small donation toward their sports day.',
    options: [
      { label: 'Donate ₹40', description: 'Goodwill in the neighborhood.', effects: [{ kind: 'cash', amount: -40 }, { kind: 'reputation', amount: 3 }] },
      { label: "Can't spare it today", description: 'No hard feelings.', effects: [{ kind: 'none' }] },
    ],
  }),
  power_cut: DecisionDefSchema.parse({
    id: 'power_cut',
    title: 'Power Cut Warning',
    icon: '⚡',
    prompt: 'The area expects a power cut later — your staff asks about backup fuel for the stove.',
    options: [
      { label: 'Buy backup fuel (₹20)', description: 'Service keeps running smoothly.', effects: [{ kind: 'cash', amount: -20 }] },
      { label: 'Risk it', description: 'Might jam the kettle later.', effects: [{ kind: 'equipmentCondition', amount: -8 }] },
    ],
    requiresStaff: true,
  }),
}
