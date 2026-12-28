import { mealPer100g, type AiMealEstimate, type AiMealInput, type AiMealOutput } from '@scale/shared'
import { aiRequest, type AiResult } from './aiRequest'
import { api } from './api'
import type { Food } from './openFoodFacts'

const PREFIX = 'ai:'

/** The AI's estimate of the meal in the photos, or why there is none. Needs the network. */
export function estimateMeal(input: AiMealInput, signal?: AbortSignal): Promise<AiResult<AiMealOutput>> {
  return aiRequest(api.ai.meal.$post({ json: input }, { init: { signal } }), signal)
}

/**
 * An estimate as a Food, per 100 g like the others, to add at the estimated grams: the quantity
 * stays editable. Never saved to any food database; only the log keeps it, as for any food.
 */
export function createAiFood(estimate: AiMealEstimate): { food: Food; grams: number } {
  return {
    food: { code: `${PREFIX}${crypto.randomUUID()}`, name: estimate.name, ...mealPer100g(estimate) },
    grams: Math.round(estimate.grams),
  }
}

export function isAiFood(food: Food): boolean {
  return food.code.startsWith(PREFIX)
}
