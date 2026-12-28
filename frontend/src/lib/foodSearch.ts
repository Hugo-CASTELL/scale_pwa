import type { UsdaBrandedFood, UsdaFood } from '@scale/shared'
import { api } from './api'
import { lookupOpenFoodFacts, searchOpenFoodFacts, type Food } from './openFoodFacts'
import { scaleFoodToFood } from './scaleFoods'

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

/** Where a scanned product was found: shown with it (Open Food Facts' license asks for it). */
export type FoodSource = 'scale' | 'usda' | 'openFoodFacts'
export type FoundFood = { food: Food; source: FoodSource }

/** The user's own food, else the public one, from the Scale database. Its code stays the barcode. */
async function lookupScale(code: string, signal?: AbortSignal): Promise<Food | null> {
  const res = await api.foods.barcode[':code'].$get({ param: { code } }, { init: { signal } })
  if (!res.ok) throw new Error(`Scale lookup failed: ${res.status}`)
  const food = await res.json()
  return food && scaleFoodToFood(food, code)
}

/** Rejects instead of resolving to null, so that Promise.any skips it. */
const NOT_FOUND = Symbol('not found')

/**
 * Open Food Facts and the USDA's branded foods, both at once: the first to find it wins, and
 * the other lookup is aborted. Null if both answered that they don't have it. Throws if one
 * failed and the other didn't find it (we can't say the product is unknown), or if aborted.
 */
async function lookupElsewhere(code: string, signal: AbortSignal): Promise<FoundFood | null> {
  const race = new AbortController()
  const abort = () => race.abort(signal.reason)
  signal.addEventListener('abort', abort, { once: true })

  const found = (lookup: Promise<Food | null>, source: FoodSource) =>
    lookup.then((food) => (food ? { food, source } : Promise.reject(NOT_FOUND)))
  try {
    return await Promise.any([
      found(lookupUsda(code, race.signal), 'usda'),
      found(lookupOpenFoodFacts(code, race.signal), 'openFoodFacts'),
    ])
  } catch (error) {
    signal.throwIfAborted()
    const errors = error instanceof AggregateError ? error.errors : [error]
    const failures = errors.filter((reason) => reason !== NOT_FOUND)
    if (failures.length === 0) return null
    console.warn('[barcode] lookup failed', failures)
    throw failures[0]
  } finally {
    race.abort() // The loser, if it is still running.
    signal.removeEventListener('abort', abort)
  }
}

/**
 * Finds the product with this barcode: in the Scale database first (the user's own food, else
 * the public one), else on Open Food Facts and in the USDA's branded foods. All start at once,
 * so Scale costs no wait; a Scale failure only means the others answer. Null if none has it.
 * Throws if the others failed without finding it, or if the lookup is aborted.
 */
export async function lookupBarcode(code: string, signal?: AbortSignal): Promise<FoundFood | null> {
  const others = new AbortController()
  const abort = () => others.abort(signal?.reason)
  signal?.addEventListener('abort', abort, { once: true })

  const elsewhere = lookupElsewhere(code, others.signal)
  // Handled below; this keeps a failure from being reported as unhandled while Scale answers.
  elsewhere.catch(() => {})
  try {
    const own = await lookupScale(code, signal).catch((error: unknown) => {
      signal?.throwIfAborted()
      console.warn('[barcode] Scale lookup failed', error)
      return null
    })
    if (own) {
      others.abort()
      return { food: own, source: 'scale' }
    }
    return await elsewhere
  } finally {
    signal?.removeEventListener('abort', abort)
  }
}
