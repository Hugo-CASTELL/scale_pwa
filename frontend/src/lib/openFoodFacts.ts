import { z } from 'zod'

const SEARCH_URL = 'https://search.openfoodfacts.org/search'
const PRODUCT_URL = 'https://world.openfoodfacts.org/api/v2/product'
/** More than we show, to pick the best documented products among the most relevant ones. */
const CANDIDATES = 30

/** A food from any source. Nutrition values are per 100 g. */
export type Food = {
  /**
   * A barcode (a string: leading zeros matter), `usda:<fdcId>`, `quick:<uuid>` (see quickAdd.ts),
   * `ai:<uuid>` (see aiMeal.ts), or `label:<uuid>` for a label read without a barcode (scaleFoods.ts).
   */
  code: string
  name: string
  brand?: string
  kcal: number
  protein: number
  carbs: number
  fat: number
}

/** The food's nutrition for `grams` of it, instead of per 100 g. */
export function scaleFood(food: Food, grams: number): Food {
  const ratio = grams / 100
  return {
    ...food,
    kcal: food.kcal * ratio,
    protein: food.protein * ratio,
    carbs: food.carbs * ratio,
    fat: food.fat * ratio,
  }
}

type Nutrition = Pick<Food, 'kcal' | 'protein' | 'carbs' | 'fat'>

/** Calories and macros of several foods together (already scaled to their quantities). */
export function sumNutrition(foods: Nutrition[]): Nutrition {
  return foods.reduce(
    (sum, food) => ({
      kcal: sum.kcal + food.kcal,
      protein: sum.protein + food.protein,
      carbs: sum.carbs + food.carbs,
      fat: sum.fat + food.fat,
    }),
    { kcal: 0, protein: 0, carbs: 0, fat: 0 },
  )
}

const REQUIRED_NUTRIMENTS = ['energy-kcal_100g', 'proteins_100g', 'carbohydrates_100g', 'fat_100g']
const EXTRA_NUTRIMENTS = ['fiber_100g', 'sugars_100g', 'saturated-fat_100g', 'salt_100g'] as const

const amount = z.number().nonnegative()
const extra = z.number().nullish()

const nutrimentsSchema = z.object({
  'energy-kcal_100g': amount,
  proteins_100g: amount,
  carbohydrates_100g: amount,
  fat_100g: amount,
  fiber_100g: extra,
  sugars_100g: extra,
  'saturated-fat_100g': extra,
  salt_100g: extra,
})

const hitSchema = z.object({
  code: z.string().min(1),
  product_name: z.string().trim().min(1),
  brands: z.array(z.string()).nullish(),
  allergens: z.array(z.string()).nullish(),
  labels: z.array(z.string()).nullish(),
  nutriments: nutrimentsSchema,
})
type Hit = z.infer<typeof hitSchema>

/** The product API is not the search one: there, brands are one comma-separated string. */
const productSchema = z.object({
  product_name: z.string().trim().min(1),
  brands: z.string().nullish(),
  nutriments: nutrimentsSchema,
})
const productResponseSchema = z.object({
  code: z.string().min(1),
  status: z.number(),
  product: z.unknown().optional(),
})

const responseSchema = z.object({ hits: z.array(z.unknown()) })

/** The search uses Lucene syntax: keep only plain words, or a stray quote is an HTTP 400. */
function toPlainWords(text: string): string {
  return text
    .replace(/[+\-=&|><!(){}[\]^"~*?:\\/]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase() // AND, OR and NOT are only operators in capitals.
}

/** How much is known about a product beyond calories and macros. */
function countExtras({ nutriments, allergens, labels }: Hit): number {
  const nutrients = EXTRA_NUTRIMENTS.filter((key) => nutriments[key] != null).length
  // No allergens listed can also mean nobody filled them in, so that doesn't count.
  const glutenKnown = Boolean(allergens?.length) || Boolean(labels?.includes('en:no-gluten'))
  return nutrients + (glutenKnown ? 1 : 0)
}

function toFood({ code, product_name, brands, nutriments }: Omit<Hit, 'allergens' | 'labels'>): Food {
  return {
    code,
    name: product_name,
    brand: brands?.[0]?.replace(/^[a-z]{2}:/, ''), // 'xx:Chobani' -> 'Chobani'
    kcal: nutriments['energy-kcal_100g'],
    protein: nutriments.proteins_100g,
    carbs: nutriments.carbohydrates_100g,
    fat: nutriments.fat_100g,
  }
}

/** Finds up to `maxResults` foods with known calories and macros, best documented first. Throws if the search fails. */
export async function searchOpenFoodFacts(
  text: string,
  maxResults: number,
  signal?: AbortSignal,
): Promise<Food[]> {
  const words = toPlainWords(text)
  if (!words) return []

  const languages = navigator.languages.map((tag) => tag.toLowerCase().split('-')[0])
  const params = new URLSearchParams({
    q: [`(${words})`, ...REQUIRED_NUTRIMENTS.map((key) => `nutriments.${key}:[0 TO *]`)].join(' AND '),
    langs: [...new Set([...languages, 'en'])].join(','),
    fields: 'code,product_name,brands,nutriments,allergens,labels',
    page_size: String(CANDIDATES),
  })
  const res = await fetch(`${SEARCH_URL}?${params}`, { signal })
  if (!res.ok) throw new Error(`Open Food Facts search failed: ${res.status}`)

  const { hits } = responseSchema.parse(await res.json())
  return hits
    .flatMap((hit) => hitSchema.safeParse(hit).data ?? [])
    .map((hit) => ({ food: toFood(hit), extras: countExtras(hit) }))
    .sort((a, b) => b.extras - a.extras) // Stable: ties stay in order of relevance.
    .slice(0, maxResults)
    .map(({ food }) => food)
}

/**
 * Finds the product with this barcode. Null if Open Food Facts doesn't have it, or doesn't
 * know its calories and macros. Throws if the lookup fails.
 */
export async function lookupOpenFoodFacts(code: string, signal?: AbortSignal): Promise<Food | null> {
  const params = new URLSearchParams({ fields: 'product_name,brands,nutriments' })
  const res = await fetch(`${PRODUCT_URL}/${encodeURIComponent(code)}?${params}`, { signal })
  if (res.status === 404) return null // Unknown barcode: the body also says status 0.
  if (!res.ok) throw new Error(`Open Food Facts lookup failed: ${res.status}`)

  const { code: knownCode, status, product } = productResponseSchema.parse(await res.json())
  const found = status === 1 ? productSchema.safeParse(product).data : undefined
  if (!found) return null
  return toFood({
    code: knownCode, // Open Food Facts' spelling (EAN-13 for a UPC-A), as in search results.
    product_name: found.product_name,
    brands: found.brands?.split(',').map((brand) => brand.trim()).filter(Boolean),
    nutriments: found.nutriments,
  })
}
