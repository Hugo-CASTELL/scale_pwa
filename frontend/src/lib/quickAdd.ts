import type { Food } from './openFoodFacts'

const PREFIX = 'quick:'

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
