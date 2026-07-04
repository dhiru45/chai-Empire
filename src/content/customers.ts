import { z } from 'zod'
import { RECIPE_IDS, type RecipeId } from './recipes'

/**
 * The Tier-0 neighborhood roster: 25 named regulars-to-be. Static identity
 * lives here; dynamic state (loyalty, visit memory) lives in the World.
 *
 * Schedule windows are minute-of-day [start, end) within opening hours
 * (06:00–21:00). Budget is the most they'll pay for one cup. Patience is
 * sim-minutes they'll wait in the queue.
 */
const CustomerDefSchema = z
  .object({
    id: z.string().min(1),
    name: z.string().min(1),
    occupation: z.string().min(1),
    favorite: z.enum(RECIPE_IDS),
    budget: z.number().positive(),
    patienceMin: z.number().positive(),
    window: z.tuple([z.number().min(360).max(1260), z.number().min(360).max(1260)]),
  })
  .refine((c) => c.window[0] < c.window[1], { message: 'window must be start < end' })

export type CustomerDef = z.infer<typeof CustomerDefSchema>

const m = (h: number, min = 0) => h * 60 + min

const RAW: Array<Omit<CustomerDef, 'window'> & { window: [number, number] }> = [
  // Dawn regulars — the working street wakes up first.
  { id: 'ramesh', name: 'Ramesh', occupation: 'Rickshaw driver', favorite: 'kadak', budget: 14, patienceMin: 10, window: [m(6), m(9)] },
  { id: 'lakshmi', name: 'Lakshmi', occupation: 'Flower seller', favorite: 'cutting', budget: 9, patienceMin: 8, window: [m(6), m(8, 30)] },
  { id: 'suresh', name: 'Suresh', occupation: 'Newspaper vendor', favorite: 'cutting', budget: 8, patienceMin: 6, window: [m(6), m(7, 30)] },
  { id: 'fatima', name: 'Fatima', occupation: 'Nurse', favorite: 'adrak', budget: 18, patienceMin: 9, window: [m(6, 30), m(8)] },
  { id: 'gopal', name: 'Gopal', occupation: 'Milkman', favorite: 'kadak', budget: 12, patienceMin: 8, window: [m(6), m(7)] },
  // Morning commuters.
  { id: 'priya', name: 'Priya', occupation: 'Bank clerk', favorite: 'plain', budget: 15, patienceMin: 8, window: [m(8), m(10)] },
  { id: 'arjun', name: 'Arjun', occupation: 'College student', favorite: 'cutting', budget: 10, patienceMin: 12, window: [m(8), m(11)] },
  { id: 'meena', name: 'Meena', occupation: 'School teacher', favorite: 'adrak', budget: 16, patienceMin: 7, window: [m(7, 30), m(9)] },
  { id: 'vikram', name: 'Vikram', occupation: 'Traffic constable', favorite: 'kadak', budget: 13, patienceMin: 9, window: [m(8), m(10, 30)] },
  { id: 'dinesh', name: 'Dinesh', occupation: 'Auto mechanic', favorite: 'kadak', budget: 12, patienceMin: 11, window: [m(9), m(11)] },
  // Midday crowd.
  { id: 'sunita', name: 'Sunita', occupation: 'Tailor', favorite: 'plain', budget: 12, patienceMin: 10, window: [m(11), m(14)] },
  { id: 'rahul', name: 'Rahul', occupation: 'Delivery rider', favorite: 'cutting', budget: 10, patienceMin: 6, window: [m(11), m(15)] },
  { id: 'anita', name: 'Anita', occupation: 'Shop owner', favorite: 'adrak', budget: 20, patienceMin: 8, window: [m(12), m(14)] },
  { id: 'iqbal', name: 'Iqbal', occupation: 'Tailoring assistant', favorite: 'plain', budget: 11, patienceMin: 12, window: [m(12), m(15)] },
  { id: 'kavita', name: 'Kavita', occupation: 'Vegetable vendor', favorite: 'cutting', budget: 9, patienceMin: 9, window: [m(11, 30), m(13, 30)] },
  // Afternoon lull & office break.
  { id: 'nikhil', name: 'Nikhil', occupation: 'IT engineer', favorite: 'adrak', budget: 25, patienceMin: 7, window: [m(15), m(17)] },
  { id: 'pooja', name: 'Pooja', occupation: 'Call-centre agent', favorite: 'plain', budget: 14, patienceMin: 8, window: [m(15), m(17, 30)] },
  { id: 'harish', name: 'Harish', occupation: 'Retired postmaster', favorite: 'plain', budget: 12, patienceMin: 15, window: [m(14), m(17)] },
  { id: 'zoya', name: 'Zoya', occupation: 'Journalism student', favorite: 'adrak', budget: 15, patienceMin: 10, window: [m(14, 30), m(17)] },
  { id: 'mohan', name: 'Mohan', occupation: 'Security guard', favorite: 'kadak', budget: 11, patienceMin: 13, window: [m(15), m(18)] },
  // Evening rush — the street fills again.
  { id: 'deepa', name: 'Deepa', occupation: 'Accountant', favorite: 'adrak', budget: 18, patienceMin: 8, window: [m(17, 30), m(20)] },
  { id: 'salim', name: 'Salim', occupation: 'Kirana shopkeeper', favorite: 'plain', budget: 13, patienceMin: 10, window: [m(18), m(20, 30)] },
  { id: 'geeta', name: 'Geeta', occupation: 'Housekeeper', favorite: 'cutting', budget: 9, patienceMin: 9, window: [m(17), m(19)] },
  { id: 'aman', name: 'Aman', occupation: 'Gym trainer', favorite: 'kadak', budget: 16, patienceMin: 7, window: [m(18), m(20, 30)] },
  { id: 'tara', name: 'Tara', occupation: 'Street artist', favorite: 'adrak', budget: 14, patienceMin: 14, window: [m(17), m(20)] },
]

export const CUSTOMERS: CustomerDef[] = RAW.map((c) => CustomerDefSchema.parse(c))

export const CUSTOMERS_BY_ID: ReadonlyMap<string, CustomerDef> = new Map(
  CUSTOMERS.map((c) => [c.id, c]),
)

/** Recipes at least one roster customer favors — content sanity helper. */
export const FAVORED_RECIPES: ReadonlySet<RecipeId> = new Set(CUSTOMERS.map((c) => c.favorite))
