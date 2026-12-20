import { z } from 'zod'

const SEARCH_URL = 'https://search.openfoodfacts.org/search'
/** More than we show, to pick the best documented products among the most relevant ones. */
const CANDIDATES = 30

/** A food from any source. Nutrition values are per 100 g. */
export type Food = {
  /** Barcode on Open Food Facts (a string: leading zeros matter), or `usda:<fdcId>`. */
  code: string
  name: string
  brand?: string
  kcal: number
  protein: number
  carbs: number
  fat: number
}

const REQUIRED_NUTRIMENTS = ['energy-kcal_100g', 'proteins_100g', 'carbohydrates_100g', 'fat_100g']
const EXTRA_NUTRIMENTS = ['fiber_100g', 'sugars_100g', 'saturated-fat_100g', 'salt_100g'] as const

const amount = z.number().nonnegative()
const extra = z.number().nullish()

const hitSchema = z.object({
  code: z.string().min(1),
  product_name: z.string().trim().min(1),
  brands: z.array(z.string()).nullish(),
  allergens: z.array(z.string()).nullish(),
  labels: z.array(z.string()).nullish(),
  nutriments: z.object({
    'energy-kcal_100g': amount,
    proteins_100g: amount,
    carbohydrates_100g: amount,
    fat_100g: amount,
    fiber_100g: extra,
    sugars_100g: extra,
    'saturated-fat_100g': extra,
    salt_100g: extra,
  }),
})
type Hit = z.infer<typeof hitSchema>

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

function toFood({ code, product_name, brands, nutriments }: Hit): Food {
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
