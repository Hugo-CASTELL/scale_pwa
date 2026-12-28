import { mealPer100g, type AiMealEstimate, type AiMealInput, type AiMealOutput } from '@scale/shared'
import { api } from './api'
import type { Food } from './openFoodFacts'

const PREFIX = 'ai:'

export type AiMealError = 'offline' | 'consent_required' | 'rate_limited' | 'unavailable' | 'failed'

/** The AI's estimate of the meal in the photos, or why there is none. Needs the network. */
export async function estimateMeal(
  input: AiMealInput,
  signal?: AbortSignal,
): Promise<{ ok: true; output: AiMealOutput } | { ok: false; error: AiMealError }> {
  try {
    const res = await api.ai.meal.$post({ json: input }, { init: { signal } })
    if (res.ok) return { ok: true, output: await res.json() }
    if (res.status === 403) return { ok: false, error: 'consent_required' }
    if (res.status === 429) return { ok: false, error: 'rate_limited' }
    if (res.status === 503) return { ok: false, error: 'unavailable' }
    return { ok: false, error: 'failed' }
  } catch (error) {
    if (signal?.aborted) throw error
    return { ok: false, error: error instanceof TypeError || !navigator.onLine ? 'offline' : 'failed' }
  }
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
