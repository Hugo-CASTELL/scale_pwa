import { z } from 'zod'
import { AI_MAX_NAME, aiImage, lowerEnum, MAX_KCAL_PER_GRAM } from './ai.ts'
import { barcode } from './usda.ts'

/** A label photo, and optionally the front of the pack for its name. */
export const AI_LABEL_MAX_IMAGES = 2
const KJ_PER_KCAL = 4.184
const MAX_KCAL_PER_100 = MAX_KCAL_PER_GRAM * 100
/** Labels round each value: up to half a unit each, so a few kcal either way. */
const KCAL_MARGIN = 15
/** Alcohol: 7 kcal per gram, and not among the macros. */
const ALCOHOL_KCAL_PER_GRAM = 7

/** What the amounts are per: 100 g of a solid, or 100 ml of a drink. */
export const foodUnit = z.enum(['g', 'ml'])
export type FoodUnit = z.infer<typeof foodUnit>

/** Photos of a nutrition label: the label itself, and optionally the front of the pack. */
export const aiLabelInput = z.object({
  images: z.array(aiImage).min(1).max(AI_LABEL_MAX_IMAGES),
})
export type AiLabelInput = z.infer<typeof aiLabelInput>

/**
 * What the provider is asked to answer: what is printed, as printed. Null for what isn't
 * there: it must not guess. Converted to per 100 here (toLabelOutput), never by the model.
 * Its JSON Schema is in the backend (ai/label.ts).
 */
/** A printed number: negative or infinite makes the whole answer malformed. */
const readValue = z.number().finite().nonnegative().nullable()

export const aiLabelAnswer = z.object({
  status: lowerEnum(['ok', 'not_label', 'unreadable'] as const),
  name: z.string().nullable(),
  brand: z.string().nullable(),
  unit: lowerEnum(['g', 'ml'] as const).nullable(),
  /** What the printed values are for: 100 g or ml, or one serving. */
  basis: lowerEnum(['per100', 'serving'] as const).nullable(),
  /** In `unit`. Only needed when `basis` is serving. */
  servingSize: readValue,
  kcal: readValue,
  kj: readValue,
  protein: readValue,
  carbs: readValue,
  fat: readValue,
})
export type AiLabelAnswer = z.infer<typeof aiLabelAnswer>

/**
 * A label as read, per 100 g or ml. A value is null when it wasn't printed, or when it was
 * per serving without the serving's size: the user fills it in.
 */
export const aiLabelReading = z.object({
  ok: z.literal(true),
  name: z.string().nullable(),
  brand: z.string().nullable(),
  unit: foodUnit,
  kcal: readValue,
  protein: readValue,
  carbs: readValue,
  fat: readValue,
})
export type AiLabelReading = z.infer<typeof aiLabelReading>

/** No reading: the photos show no nutrition label, or it can't be read. */
const aiLabelRefusal = z.object({
  ok: z.literal(false),
  reason: z.enum(['not_label', 'unreadable']),
})

export const aiLabelOutput = z.union([aiLabelReading, aiLabelRefusal])
export type AiLabelOutput = z.infer<typeof aiLabelOutput>

/** Empty text means not printed. */
function text(value: string | null): string | null {
  const trimmed = value?.trim().slice(0, AI_MAX_NAME)
  return trimmed ? trimmed : null
}

/**
 * The provider's raw JSON as the API's answer, per 100: per serving values are scaled by
 * 100 / serving size, and kJ becomes kcal when only kJ is printed. Null if the answer is
 * malformed (negative or infinite values, an unknown status).
 */
export function toLabelOutput(raw: unknown): AiLabelOutput | null {
  const answer = aiLabelAnswer.safeParse(raw)
  if (!answer.success) return null
  const { status, name, brand, unit, basis, servingSize, kj, protein, carbs, fat } = answer.data
  if (status !== 'ok') return { ok: false, reason: status }

  // Per serving without its size, or no basis at all: the values can't be put per 100.
  const factor = basis === 'per100' ? 1 : basis === 'serving' && servingSize ? 100 / servingSize : null
  const per100 = (value: number | null) => (value === null || factor === null ? null : value * factor)
  const kcal = answer.data.kcal ?? (kj === null ? null : kj / KJ_PER_KCAL)

  return aiLabelReading.parse({
    ok: true,
    name: text(name),
    brand: text(brand),
    unit: unit ?? 'g',
    kcal: per100(kcal),
    protein: per100(protein),
    carbs: per100(carbs),
    fat: per100(fat),
  })
}

const per100 = z.number().finite().nonnegative()

/** The values the user confirmed, per 100 g or ml. Public foods also need a barcode and plausible values. */
export const foodInput = z
  .object({
    /** As scanned: stored as GTIN-14. Missing when the label was read without a barcode. */
    gtin: barcode.optional(),
    name: z.string().trim().min(1).max(AI_MAX_NAME),
    brand: z.string().trim().max(AI_MAX_NAME).optional(),
    unit: foodUnit,
    kcal: per100.max(MAX_KCAL_PER_100),
    protein: per100.max(100),
    carbs: per100.max(100),
    fat: per100.max(100),
    /** In the Scale database, seen by every user. Else only by its author. */
    isPublic: z.boolean(),
  })
  .refine(({ isPublic, gtin }) => !isPublic || gtin !== undefined, {
    message: 'A public food needs a barcode',
    path: ['gtin'],
  })
export type FoodInput = z.infer<typeof foodInput>

/** A food of the Scale database, as the API sends it. */
export const scaleFood = z.object({
  id: z.number().int(),
  /** GTIN-14, or null for a private food read without a barcode. */
  gtin: z.string().nullable(),
  name: z.string(),
  brand: z.string().nullable(),
  unit: foodUnit,
  kcal: z.number(),
  protein: z.number(),
  carbs: z.number(),
  fat: z.number(),
  isPublic: z.boolean(),
})
export type ScaleFood = z.infer<typeof scaleFood>

/**
 * The food as saved. `keptPrivate`: it was asked public, but another user's public food
 * already has this barcode, so it was saved private instead.
 */
export const saveFoodOutput = z.object({ food: scaleFood, keptPrivate: z.boolean() })
export type SaveFoodOutput = z.infer<typeof saveFoodOutput>

export type PlausibilityProblem = 'macros_over_100' | 'kcal_too_high' | 'kcal_too_low'

/**
 * What can't be right in values per 100, for a food every user will see. Macros together
 * weigh at most 100. Calories must roughly match the macros (4 kcal/g protein and carbs,
 * 9 fat), with room for alcohol (7 kcal/g, outside the macros: up to the rest of the 100) and
 * for fibre counted in the carbs (about 2 kcal/g instead of 4), plus labels' rounding.
 */
export function plausibilityProblems({ kcal, protein, carbs, fat }: Pick<FoodInput, 'kcal' | 'protein' | 'carbs' | 'fat'>): PlausibilityProblem[] {
  const problems: PlausibilityProblem[] = []
  const macros = protein + carbs + fat
  if (macros > 100) problems.push('macros_over_100')
  const highest = 4 * protein + 4 * carbs + 9 * fat + ALCOHOL_KCAL_PER_GRAM * Math.max(0, 100 - macros) + KCAL_MARGIN
  const lowest = 4 * protein + 2 * carbs + 9 * fat - KCAL_MARGIN
  if (kcal > highest) problems.push('kcal_too_high')
  if (kcal < lowest) problems.push('kcal_too_low')
  return problems
}
