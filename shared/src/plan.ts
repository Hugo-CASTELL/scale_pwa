import { z } from 'zod'
import { kcalFromGrams } from './computePlan.ts'
import { localDate, SYNC_MAX_CHANGES } from './foodLog.ts'

/** Weekly pace, from the fastest cut to the fastest bulk. */
export const PACES = ['aggressiveCut', 'cut', 'leanCut', 'maintain', 'leanBulk', 'bulk'] as const
export const ACTIVITY_LEVELS = ['sedentary', 'light', 'moderate', 'very', 'extra'] as const
/**
 * Styles of each kind of workout, lightest first. Two each: finer choices (strength or
 * hypertrophy, zone 3 or zone 4–5) moved the goal by less than the estimate's own error.
 */
export const GYM_STYLES = ['steady', 'circuit'] as const
export const CARDIO_STYLES = ['easy', 'hard'] as const

/** Ranges the maths accepts. The quizzes ask within them. */
export const LIMITS = {
  age: { min: 18, max: 100 },
  // Wider than the metric field (120–230), because the imperial fields reach 7 ft 11 in.
  heightCm: { min: 100, max: 250 },
  weightKg: { min: 30, max: 300 },
  steps: { min: 0, max: 50000 },
  bodyFat: { min: 3, max: 60 },
  // At least one: a session only exists when its kind of workout was ticked.
  sessionsPerWeek: { min: 1, max: 14 },
  sessionMinutes: { min: 10, max: 300 },
  sessionKcal: { min: 0, max: 3000 },
  proteinPerKg: { min: 0.8, max: 3.3 },
  fatPerKg: { min: 0.3, max: 2.5 },
  fatPct: { min: 15, max: 80 },
  /** A daily goal set by hand, and its macros in grams. */
  manualKcal: { min: 800, max: 10000 },
  manualGrams: { min: 0, max: 1000 },
} as const

/** How far the weigh-ins may correct the maintenance, either way, in kcal a day. */
export const MAX_MAINTENANCE_SHIFT = 500

const range = ({ min, max }: { min: number; max: number }) => z.number().min(min).max(max)
const intRange = (limits: { min: number; max: number }) => range(limits).int()

export const pace = z.enum(PACES)
export type Pace = z.infer<typeof pace>
export const activityLevel = z.enum(ACTIVITY_LEVELS)
export type ActivityLevel = z.infer<typeof activityLevel>
export type GymStyle = (typeof GYM_STYLES)[number]
export type CardioStyle = (typeof CARDIO_STYLES)[number]

/** Workouts of one kind: their length and style, or the active calories a watch gives. */
export type Session<Style extends string> =
  | { by: 'style'; perWeek: number; style: Style; minutes: number }
  | { by: 'watch'; perWeek: number; kcal: number }

// Plans saved before 2026-12-26 had three styles of each: read as the two that replaced them.
// Nothing was deployed then, so only development data has them: these can go before launch.
const gymStyle = z.union([z.enum(GYM_STYLES), z.enum(['strength', 'hypertrophy']).transform(() => 'steady' as const)])
const cardioStyle = z.union([
  z.enum(CARDIO_STYLES),
  z.literal('zone12').transform(() => 'easy' as const),
  z.enum(['zone3', 'zone45']).transform(() => 'hard' as const),
])

function session<Style extends z.ZodType<string>>(style: Style) {
  const perWeek = intRange(LIMITS.sessionsPerWeek)
  return z.discriminatedUnion('by', [
    z.object({ by: z.literal('style'), perWeek, style, minutes: intRange(LIMITS.sessionMinutes) }),
    // Active calories per session, not the total: the base already counts the rest.
    z.object({ by: z.literal('watch'), perWeek, kcal: intRange(LIMITS.sessionKcal) }),
  ])
}

// Plans saved before 2026-12-26 kept the steps in refine too, and those were the ones counted:
// moved to `activity`. Only development data has them: this can go before launch.
function moveRefineSteps(input: unknown): unknown {
  if (typeof input !== 'object' || input === null || !('refine' in input)) return input
  const { refine } = input
  if (typeof refine !== 'object' || refine === null || !('steps' in refine)) return input
  const { steps, ...rest } = refine
  return { ...input, activity: { by: 'steps', steps }, refine: rest }
}

const manualGrams = intRange(LIMITS.manualGrams)

/**
 * Set by hand on Track, over what the quizzes found: the calories alone (the macro rules split
 * them), or the macros in grams, the calories following from them.
 */
export const planManual = z.discriminatedUnion('by', [
  z.object({ by: z.literal('kcal'), kcal: intRange(LIMITS.manualKcal) }),
  z
    .object({ by: z.literal('macros'), protein: manualGrams, fat: manualGrams, carbs: manualGrams })
    .refine((grams) => {
      const kcal = kcalFromGrams(grams)
      return kcal >= LIMITS.manualKcal.min && kcal <= LIMITS.manualKcal.max
    }, 'The calories of these macros are out of range'),
])
export type PlanManual = z.infer<typeof planManual>

const planFields = z.object({
  /** Only for display and to prefill the quizzes: the maths is metric. */
  unit: z.enum(['metric', 'imperial']),
  sex: z.enum(['male', 'female']),
  // The age limits depend on the year, so the quizzes check them.
  birthYear: z.number().int().min(1900).max(2200),
  heightCm: range(LIMITS.heightCm),
  weightKg: range(LIMITS.weightKg),
  pace,
  activity: z.discriminatedUnion('by', [
    z.object({ by: z.literal('steps'), steps: intRange(LIMITS.steps) }),
    z.object({ by: z.literal('level'), level: activityLevel }),
  ]),
  /** When set, its workouts are added to the steps, which replace the activity level in the maths. */
  refine: z
    .object({
      bodyFat: range(LIMITS.bodyFat).nullable(),
      /** Lifts regularly: lifting was ticked in the refine quiz. */
      lifts: z.boolean(),
      gym: session(gymStyle).nullable(),
      cardio: session(cardioStyle).nullable(),
    })
    .nullable(),
  /** Rules, not grams: the grams follow the calories. */
  macros: z
    .object({
      proteinPerKg: range(LIMITS.proteinPerKg),
      fat: z.discriminatedUnion('by', [
        z.object({ by: z.literal('perKg'), value: range(LIMITS.fatPerKg) }),
        z.object({ by: z.literal('percent'), value: range(LIMITS.fatPct) }),
      ]),
    })
    .nullable(),
  /** Defaults to null: plans saved before 2026-12-26 didn't have it. */
  manual: planManual.nullable().default(null),
  /**
   * Added to the maintenance the formulas give, in kcal a day: what the weigh-ins showed they
   * got wrong (Track's "How you're doing"). The maintenance, not the goal alone: lowering only the
   * goal would make the plan look faster, and the next check would ask for less again. Defaults
   * to 0: plans saved before 2026-12-27 didn't have it.
   */
  maintenanceShift: z.number().int().min(-MAX_MAINTENANCE_SHIFT).max(MAX_MAINTENANCE_SHIFT).default(0),
  /**
   * Weigh-ins before this local day don't count when checking the pace: a holiday or a diet
   * break, planned. In the future while the break goes on. Defaults to null, like the shift.
   */
  trackFrom: localDate.nullable().default(null),
})

/**
 * Everything the quizzes asked. Each quiz edits its own part; `computePlan` turns the whole
 * into a target.
 */
export const planData = z.preprocess(
  moveRefineSteps,
  // The maths adds workouts to the steps, which a level can't give: the refine quiz asks them.
  planFields.refine((plan) => !plan.refine || plan.activity.by === 'steps', {
    message: 'A refined plan counts steps',
    path: ['activity'],
  }),
)
export type PlanData = z.infer<typeof planData>
export type PlanRefine = NonNullable<PlanData['refine']>
export type PlanMacros = NonNullable<PlanData['macros']>

const grams = z.number().int().nonnegative()

export const macroSplit = z.object({ protein: grams, fat: grams, carbs: grams })
export type MacroSplit = z.infer<typeof macroSplit>

export const macroWarnings = z.object({
  /** Protein alone asked for more than the calories: cut to fit, nothing left for fat and carbs. */
  proteinCapped: z.boolean(),
  /** Protein and fat asked for more than the calories: fat cut to fit, nothing left for carbs. */
  fatTrimmed: z.boolean(),
  /** Less than 0.5 g of fat per kg. */
  lowFat: z.boolean(),
})
export type MacroWarnings = z.infer<typeof macroWarnings>

export const planResult = z.object({
  bmr: z.number().int(),
  maintenance: z.number().int(),
  kcal: z.number().int(),
  /** The pace really applied, signed, in % of body weight a week. */
  ratePct: z.number(),
  /** Why the pace asked for wasn't fully applied. */
  limited: z.enum(['cap', 'floor', 'underweight']).nullable(),
  /** Whole grams. */
  macros: macroSplit.nullable(),
  warnings: macroWarnings,
  /** What the quizzes alone give, when the goal is set by hand. */
  computedKcal: z.number().int().nullable().default(null),
})
export type PlanResult = z.infer<typeof planResult>

/**
 * A plan from a local day on, until the next one starts. One per user and day: `from` is the
 * key, so a new plan on a day that has one replaces it. Like weights, `updatedAt` decides which
 * copy wins between devices, and a deleted plan is kept with `deletedAt` set, so the deletion
 * syncs too.
 *
 * The result is saved with the data, so a past day keeps its target when the formulas change.
 *
 * Without data nor result, it stops the plans before it: no goal from that day on, while the
 * days before keep theirs.
 */
const planEntryBase = {
  from: localDate,
  updatedAt: z.number().int(),
  deletedAt: z.number().int().nullable(),
}
export const planEntry = z.union([
  z.object({ ...planEntryBase, data: planData, result: planResult }),
  z.object({ ...planEntryBase, data: z.null(), result: z.null() }),
])
export type PlanEntry = z.infer<typeof planEntry>

/**
 * A device sends what changed on it and the last version it got from the server (0 the first
 * time), and gets back what changed elsewhere since. At most one change per start day: `from`
 * is the key.
 */
export const planSyncInput = z.object({
  changes: z
    .array(planEntry)
    .max(SYNC_MAX_CHANGES)
    .refine((changes) => new Set(changes.map(({ from }) => from)).size === changes.length, {
      message: 'At most one change per day',
    }),
  cursor: z.number().int().nonnegative(),
})
export type PlanSyncInput = z.infer<typeof planSyncInput>

/**
 * The plans stored since `cursor` (the device's own changes included), and the cursor to send
 * next time. `more`: there are others, ask again right away with the new cursor.
 */
export const planSyncOutput = z.object({
  entries: z.array(planEntry),
  cursor: z.number().int().nonnegative(),
  more: z.boolean(),
})
export type PlanSyncOutput = z.infer<typeof planSyncOutput>
