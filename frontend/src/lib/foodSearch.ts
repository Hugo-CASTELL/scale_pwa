import type { UsdaBrandedFood, UsdaFood } from '@scale/shared'
import { api } from './api'
import { lookupOpenFoodFacts, searchOpenFoodFacts, type Food } from './openFoodFacts'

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

/** Manufacturers type many USDA names in capitals: "CHIPS AHOY!" -> "Chips Ahoy!". */
function fromCapitals(text: string, eachWord: boolean): string {
  if (text !== text.toUpperCase()) return text
  const lower = text.toLowerCase()
  return eachWord
    ? lower.replace(/(^|[\s-])(\p{L})/gu, (_, before: string, letter: string) => before + letter.toUpperCase())
    : lower.charAt(0).toUpperCase() + lower.slice(1)
}

/** Null when calories or macros are unknown, so that Open Food Facts can still answer. */
function brandedToFood(food: UsdaBrandedFood): Food | null {
  const { fdcId, description, brandName, brandOwner, kcal, protein, carbs, fat } = food
  if (kcal === null || protein === null || carbs === null || fat === null) return null
  const brand = brandName ?? brandOwner
  return {
    code: `usda:${fdcId}`,
    name: fromCapitals(description, false),
    brand: brand ? fromCapitals(brand, true) : undefined,
    kcal,
    protein,
    carbs,
    fat,
  }
}

async function lookupUsda(code: string, signal: AbortSignal): Promise<Food | null> {
  const res = await api.usda.barcode[':code'].$get({ param: { code } }, { init: { signal } })
  if (!res.ok) throw new Error(`USDA lookup failed: ${res.status}`)
  const food = await res.json()
  return food && brandedToFood(food)
}

/** Rejects instead of resolving to null, so that Promise.any skips it. */
const NOT_FOUND = Symbol('not found')

/**
 * Finds the product with this barcode on Open Food Facts and in the USDA's branded foods,
 * both at once: the first to find it wins, and the other lookup is aborted. Null if both
 * answered that they don't have it. Throws if one failed and the other didn't find it
 * (we can't say the product is unknown), or if the lookup is aborted.
 */
export async function lookupBarcode(code: string, signal?: AbortSignal): Promise<Food | null> {
  const race = new AbortController()
  const abort = () => race.abort(signal?.reason)
  signal?.addEventListener('abort', abort, { once: true })

  const found = (lookup: Promise<Food | null>) => lookup.then((food) => food ?? Promise.reject(NOT_FOUND))
  try {
    return await Promise.any([found(lookupUsda(code, race.signal)), found(lookupOpenFoodFacts(code, race.signal))])
  } catch (error) {
    signal?.throwIfAborted()
    const errors = error instanceof AggregateError ? error.errors : [error]
    const failures = errors.filter((reason) => reason !== NOT_FOUND)
    if (failures.length === 0) return null
    console.warn('[barcode] lookup failed', failures)
    throw failures[0]
  } finally {
    race.abort() // The loser, if it is still running.
    signal?.removeEventListener('abort', abort)
  }
}
