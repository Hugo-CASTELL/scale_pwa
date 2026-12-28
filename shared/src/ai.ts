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
