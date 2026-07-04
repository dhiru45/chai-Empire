import { z } from 'zod'

/**
 * Missions with derived progress (the prototype's best pattern, kept
 * verbatim — see docs/01-PROTOTYPE-AUDIT.md §2). Progress is computed from
 * World facts each check, never incremented by hand, so it can never miss
 * an event and is safe to recompute after a save/migration.
 */
export const QUEST_KINDS = [
  'served_total',
  'revenue_total',
  'reputation_at_least',
  'staff_hired',
  'supplier_trust_at_least',
  'tier_at_least',
  'day_at_least',
  'decisions_resolved',
  'story_stage',
] as const
export type QuestKind = (typeof QUEST_KINDS)[number]

const QuestDefSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  description: z.string().min(1),
  kind: z.enum(QUEST_KINDS),
  target: z.number().positive(),
  rewardCash: z.number().min(0),
  rewardXp: z.number().min(0),
  /** Only meaningful for kind 'story_stage'. */
  storyId: z.string().optional(),
})

export type QuestDef = z.infer<typeof QuestDefSchema>

export const QUESTS: QuestDef[] = [
  { id: 'first_cup', title: 'First Cup', description: 'Serve your first customer.', kind: 'served_total', target: 1, rewardCash: 20, rewardXp: 10 },
  { id: 'morning_rush', title: 'Morning Rush', description: 'Serve 25 customers.', kind: 'served_total', target: 25, rewardCash: 60, rewardXp: 25 },
  { id: 'regular_crowd', title: 'Regular Crowd', description: 'Serve 100 customers.', kind: 'served_total', target: 100, rewardCash: 150, rewardXp: 50 },
  { id: 'street_legend', title: 'Street Legend', description: 'Serve 500 customers.', kind: 'served_total', target: 500, rewardCash: 600, rewardXp: 150 },
  { id: 'chai_wala', title: 'Chai Wala', description: 'Earn ₹1,000 lifetime revenue.', kind: 'revenue_total', target: 1000, rewardCash: 100, rewardXp: 40 },
  { id: 'small_fortune', title: 'Small Fortune', description: 'Earn ₹10,000 lifetime revenue.', kind: 'revenue_total', target: 10_000, rewardCash: 500, rewardXp: 120 },
  { id: 'beloved_stall', title: 'Beloved Stall', description: 'Reach 70 reputation.', kind: 'reputation_at_least', target: 70, rewardCash: 180, rewardXp: 60 },
  { id: 'talk_of_the_street', title: 'Talk of the Street', description: 'Reach 90 reputation.', kind: 'reputation_at_least', target: 90, rewardCash: 400, rewardXp: 100 },
  { id: 'first_hire', title: 'First Hire', description: 'Hire your first staff member.', kind: 'staff_hired', target: 1, rewardCash: 100, rewardXp: 50 },
  { id: 'small_team', title: 'Small Team', description: 'Have 2 staff on the payroll.', kind: 'staff_hired', target: 2, rewardCash: 200, rewardXp: 80 },
  { id: 'trusted_dairy', title: 'Trusted Partner', description: "Reach 50 trust with Gopal's Dairy.", kind: 'supplier_trust_at_least', target: 50, rewardCash: 150, rewardXp: 45 },
  { id: 'tapri_owner', title: 'Tapri Owner', description: 'Upgrade to a fixed stall.', kind: 'tier_at_least', target: 1, rewardCash: 250, rewardXp: 100 },
  { id: 'forty_days', title: 'Forty Days', description: 'Reach business day 40.', kind: 'day_at_least', target: 40, rewardCash: 300, rewardXp: 90 },
  { id: 'tough_calls', title: 'Tough Calls', description: 'Resolve 5 morning dilemmas.', kind: 'decisions_resolved', target: 5, rewardCash: 90, rewardXp: 35 },
  { id: 'meenas_exams', title: "Meena's Big Day", description: "See Meena's story through.", kind: 'story_stage', target: 3, rewardCash: 150, rewardXp: 70, storyId: 'meena_exams' },
].map((q) => QuestDefSchema.parse(q))
