import type { UsdaFood } from '@scale/shared'
import { api } from './api'
import { searchOpenFoodFacts, type Food } from './openFoodFacts'

/** For both sources together. */
const MAX_RESULTS = 10

/** Undefined when calories or macros are unknown: like for Open Food Facts, we need them all. */
function toFood({ fdcId, description, kcal, protein, carbs, fat }: UsdaFood): Food | undefined {
  if (kcal === null || protein === null || carbs === null || fat === null) return undefined
  return {
    code: `usda:${fdcId}`,
    name: description.replace(/\s*\(includes foods for usda's[^)]*\)/i, ''),
    kcal,
    protein,
    carbs,
    fat,
  }
}

async function searchUsda(name: string, signal?: AbortSignal): Promise<Food[]> {
  const res = await api.usda.search.$get({ query: { name } }, { init: { signal } })
  if (!res.ok) throw new Error(`USDA search failed: ${res.status}`)
  return (await res.json()).flatMap((food) => toFood(food) ?? [])
}

/**
 * Finds up to 10 foods: raw ingredients from the USDA first, then products from Open Food
 * Facts in the places left. If one source fails, the other one's foods are still returned.
 * Throws if there is nothing to show because of a failure, or if the search is aborted.
 */
export async function searchFoods(text: string, signal?: AbortSignal): Promise<Food[]> {
  let usdaFoods: Food[] = []
  try {
    usdaFoods = (await searchUsda(text, signal)).slice(0, MAX_RESULTS)
  } catch (error) {
    signal?.throwIfAborted()
    console.warn('[search] USDA unavailable', error)
  }

  const placesLeft = MAX_RESULTS - usdaFoods.length
  if (placesLeft === 0) return usdaFoods

  try {
    return [...usdaFoods, ...(await searchOpenFoodFacts(text, placesLeft, signal))]
  } catch (error) {
    signal?.throwIfAborted()
    if (usdaFoods.length === 0) throw error
    console.warn('[search] Open Food Facts unavailable', error)
    return usdaFoods
  }
}
