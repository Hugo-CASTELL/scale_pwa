import type { Food } from './openFoodFacts'

const PREFIX = 'quick:'

/** Atwater factors: kcal per gram of each macro. */
const KCAL_PER_GRAM = { protein: 4, carbs: 4, fat: 9 }

export function kcalFromMacros({ protein, carbs, fat }: { protein: number; carbs: number; fat: number }): number {
  return protein * KCAL_PER_GRAM.protein + carbs * KCAL_PER_GRAM.carbs + fat * KCAL_PER_GRAM.fat
}

/**
 * Nutrition typed in by hand, as a Food. Logged at 100 g, so its per-100 g values are the totals:
 * no quantity is asked for it (see `isQuickAdd`).
 */
export function createQuickAdd(name: string, nutrition: Pick<Food, 'kcal' | 'protein' | 'carbs' | 'fat'>): Food {
  return { code: `${PREFIX}${crypto.randomUUID()}`, name, ...nutrition }
}

export function isQuickAdd(food: Food): boolean {
  return food.code.startsWith(PREFIX)
}
