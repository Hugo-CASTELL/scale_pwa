import { z } from 'zod'

/** At most this many photos in one AI request. */
export const AI_MAX_IMAGES = 4
/** Per photo, decoded. Claude's own limit; four of them stay under Gemini's 20 MB per request. */
export const AI_MAX_IMAGE_BYTES = 5 * 1024 * 1024
/** The user's words about the meal: what's hidden, how it was cooked, how much. */
export const AI_MAX_DESCRIPTION = 500
/** Longest meal name kept from the AI. */
export const AI_MAX_NAME = 100
/** Pure fat, the densest food, is about 9 kcal per gram: no meal can be denser. */
export const MAX_KCAL_PER_GRAM = 9

/** A photo as base64 (no `data:` prefix), in a format both Claude and Gemini accept. */
export const aiImage = z.object({
  mediaType: z.enum(['image/jpeg', 'image/png', 'image/webp']),
  data: z
    .string()
    .regex(/^[A-Za-z0-9+/]+={0,2}$/, { message: 'Not base64' })
    .refine((data) => Math.floor((data.length * 3) / 4) <= AI_MAX_IMAGE_BYTES, {
      message: 'Image too large',
    }),
})
export type AiImage = z.infer<typeof aiImage>

/**
 * Photos of one meal, and optionally what the user says about it. `language`: the app's
 * language (i18n code, "en"), for the meal's name.
 */
export const aiMealInput = z.object({
  images: z.array(aiImage).min(1).max(AI_MAX_IMAGES),
  description: z.string().trim().max(AI_MAX_DESCRIPTION).optional(),
  language: z.string().regex(/^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$/).max(35),
})
export type AiMealInput = z.infer<typeof aiMealInput>

const amount = z.number().finite().nonnegative()

/** The AI's estimate for the whole portion shown, not per 100 g. */
export const aiMealEstimate = z
  .object({
    ok: z.literal(true),
    name: z.string().trim().min(1).max(AI_MAX_NAME),
    grams: z.number().finite().positive(),
    kcal: amount,
    protein: amount,
    carbs: amount,
    fat: amount,
  })
  .refine(({ grams, protein, carbs, fat }) => protein + carbs + fat <= grams, {
    message: 'Macros heavier than the portion',
  })
  .refine(({ grams, kcal }) => kcal <= grams * MAX_KCAL_PER_GRAM, {
    message: 'More calories than the portion can hold',
  })
export type AiMealEstimate = z.infer<typeof aiMealEstimate>

/** No estimate: the photos show no food, or too little can be seen to guess. */
export const aiMealRefusal = z.object({
  ok: z.literal(false),
  reason: z.enum(['not_food', 'unclear']),
})
export type AiMealRefusal = z.infer<typeof aiMealRefusal>

export const aiMealOutput = z.union([aiMealEstimate, aiMealRefusal])
export type AiMealOutput = z.infer<typeof aiMealOutput>

/**
 * What the provider is asked to answer: one flat object, every field required, null where it
 * doesn't apply. Flat and without unions, because that is what both providers' JSON modes
 * handle best; their JSON Schema is in the backend (ai/meal.ts).
 */
/** An enum the provider answers, lowercased first: older models may change the case. */
export const lowerEnum = <const T extends readonly [string, ...string[]]>(values: T) =>
  z.string().transform((s) => s.toLowerCase()).pipe(z.enum(values))

export const aiMealAnswer = z.object({
  status: lowerEnum(['ok', 'not_food', 'unclear']),
  name: z.string().nullable(),
  grams: z.number().nullable(),
  kcal: z.number().nullable(),
  protein: z.number().nullable(),
  carbs: z.number().nullable(),
  fat: z.number().nullable(),
})
export type AiMealAnswer = z.infer<typeof aiMealAnswer>

/**
 * The provider's raw JSON as the API's answer, or null if it is malformed or impossible
 * (negative, zero grams, macros heavier than the portion, denser than fat).
 */
export function toMealOutput(raw: unknown): AiMealOutput | null {
  const answer = aiMealAnswer.safeParse(raw)
  if (!answer.success) return null
  const { status, name, grams, kcal, protein, carbs, fat } = answer.data
  if (status !== 'ok') return { ok: false, reason: status }
  const estimate = aiMealEstimate.safeParse({ ok: true, name, grams, kcal, protein, carbs, fat })
  return estimate.success ? estimate.data : null
}

/** An estimate's nutrition per 100 g, as foods are stored, to be logged at `estimate.grams`. */
export function mealPer100g({ grams, kcal, protein, carbs, fat }: AiMealEstimate) {
  const ratio = 100 / grams
  return { kcal: kcal * ratio, protein: protein * ratio, carbs: carbs * ratio, fat: fat * ratio }
}

/** The AI requests that count against an allowance. */
export const aiKind = z.enum(['meal', 'label'])
export type AiKind = z.infer<typeof aiKind>

export type AiTier = 'free' | 'supporter'

/**
 * Supporters' fair use: meals and labels a day each, only there to stop abuse. No monthly cap:
 * supporters don't count their photos.
 */
export const AI_SUPPORTER_DAILY_CAP = 20

/**
 * What each user may ask the AI. A use is an answer with a result (an estimate, a label read);
 * an attempt is any request sent to the provider, refusals and failures included, so retries
 * cost something too. Days and months are UTC. `month: null`: no monthly cap.
 */
export const AI_ALLOWANCES = {
  free: {
    meal: { day: 1, month: 15 },
    label: { day: 1, month: null },
    attemptsPerDay: 3,
  },
  supporter: {
    meal: { day: AI_SUPPORTER_DAILY_CAP, month: null },
    label: { day: AI_SUPPORTER_DAILY_CAP, month: null },
    attemptsPerDay: 3 * AI_SUPPORTER_DAILY_CAP,
  },
} as const satisfies Record<AiTier, Record<AiKind, { day: number; month: number | null }> & { attemptsPerDay: number }>

/** A supporter while `supporterUntil` is in the future. */
export function aiTier(supporterUntil: Date | null, now: Date): AiTier {
  return supporterUntil !== null && supporterUntil.getTime() > now.getTime() ? 'supporter' : 'free'
}

/** The UTC day, "2026-12-28": AiUsage.day. */
export function utcDay(now: Date): string {
  return now.toISOString().slice(0, 10)
}

/** The UTC month, "2026-12": its days are "2026-12-01" to "2026-12-31". */
export function utcMonth(now: Date): string {
  return now.toISOString().slice(0, 7)
}

/** Which limit was reached: the user's day or month, or the free requests of everyone this month. */
export const aiQuotaScope = z.enum(['day', 'month', 'global'])
export type AiQuotaScope = z.infer<typeof aiQuotaScope>

/** One user's count for one kind: today's uses and attempts, and the month's uses (today included). */
export type AiUsageCount = { usedToday: number; attemptsToday: number; usedMonth: number }

/**
 * The limit that refuses one more request, or null if it may go. The month first: it resets
 * later, so that is the date to show.
 */
export function aiQuotaBlock(tier: AiTier, kind: AiKind, usage: AiUsageCount): 'day' | 'month' | null {
  const allowance = AI_ALLOWANCES[tier]
  const { day, month } = allowance[kind]
  if (month !== null && usage.usedMonth >= month) return 'month'
  if (usage.usedToday >= day || usage.attemptsToday >= allowance.attemptsPerDay) return 'day'
  return null
}

/** How many more results the user can get today, within every limit of theirs. */
export function aiQuotaLeft(tier: AiTier, kind: AiKind, usage: AiUsageCount): number {
  const allowance = AI_ALLOWANCES[tier]
  const { day, month } = allowance[kind]
  const left = Math.min(
    day - usage.usedToday,
    month === null ? Infinity : month - usage.usedMonth,
    allowance.attemptsPerDay - usage.attemptsToday,
  )
  return Math.max(0, left)
}

/** When a reached limit lifts: the next UTC midnight for a day, the 1st of next month otherwise. */
export function aiQuotaResetsAt(scope: AiQuotaScope, now: Date): Date {
  const y = now.getUTCFullYear()
  const m = now.getUTCMonth()
  return scope === 'day' ? new Date(Date.UTC(y, m, now.getUTCDate() + 1)) : new Date(Date.UTC(y, m + 1, 1))
}

/** Only an answer with a result is a use: a refusal (not food, unreadable…) is not. */
export function isAiResult(output: { ok: boolean }): boolean {
  return output.ok
}

/** The 402 answer of an AI request over a limit. */
export const aiQuotaReached = z.object({
  error: z.literal('quota_reached'),
  scope: aiQuotaScope,
})
export type AiQuotaReached = z.infer<typeof aiQuotaReached>

/** One kind's allowance as the user sees it. `blockedBy`: why `left` is 0, null while some are left. */
export const aiKindQuota = z.object({
  left: z.number().int().nonnegative(),
  perDay: z.number().int().positive(),
  blockedBy: aiQuotaScope.nullable(),
})
export type AiKindQuota = z.infer<typeof aiKindQuota>

/** GET /api/ai/quota. `supportUrl`: the Tipeee page, null while not set up (no support link then). */
export const aiQuota = z.object({
  supporter: z.boolean(),
  /** ISO date and time, null for a user who never supported. */
  supporterUntil: z.string().nullable(),
  supportUrl: z.string().nullable(),
  meal: aiKindQuota,
  label: aiKindQuota,
})
export type AiQuota = z.infer<typeof aiQuota>
