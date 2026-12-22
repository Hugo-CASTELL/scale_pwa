import { Hono } from 'hono'
import { zValidator } from '@hono/zod-validator'
import { and } from '@prisma/orm-postgres/orm-client'
import { barcode, toGtin14, usdaBrandedFood, usdaFood } from '@scale/shared'
import { z } from 'zod'
import { requireAuth, type AuthEnv } from '../auth/middleware.js'
import { db } from '../prisma/db.js'

const MAX_RESULTS = 10

const searchInput = z.object({ name: z.string().trim().min(1).max(100) })
const searchOutput = z.array(usdaFood).max(MAX_RESULTS)

const barcodeInput = z.object({ code: barcode })
/** Null when no product has this barcode: a 404 would look like a failure. */
const barcodeOutput = usdaBrandedFood.nullable()

/** Groups the USDA puts before the actual food: "Nuts, almonds", "Fish, salmon, raw". */
const GROUPS = new Set(['cheese', 'crustacean', 'fish', 'mollusk', 'nut', 'seed', 'spice'])

/** Lowercase words in the singular (roughly), so that "apple" finds "Apples". */
function toWords(text: string): string[] {
  return (text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).map((word) =>
    word
      .replace(/ies$/, 'y') // berries
      .replace(/(o|ch|sh|x|ss)es$/, '$1') // tomatoes, radishes
      .replace(/([^s])s$/, '$1'),
  )
}

/**
 * How well a description answers a search, as numbers to compare in order (lower is
 * better). Null if a searched word is missing. Descriptions go from the food to its
 * details ("Apples, raw, with skin"), so the earlier the searched words, the better.
 */
function rank(description: string, wanted: string[]): number[] | null {
  const plain = description.replace(/\(includes foods for usda's[^)]*\)/i, '').trim()
  const words = toWords(plain)
  if (GROUPS.has(words[0]!) && !wanted.includes(words[0]!)) words.shift()

  // The start of a word is enough, for searches as you type. Not the middle: pineapple.
  const positions = wanted.map((want) => words.findIndex((word) => word.startsWith(want)))
  if (positions.includes(-1)) return null

  return [
    wanted.every((want) => words.includes(want)) ? 0 : 1, // "egg": eggs before eggplants
    positions.reduce((sum, position) => sum + position, 0),
    words.includes('raw') ? 0 : 1,
    plain.length, // The plainest first.
  ]
}

function compareRanks(a: number[], b: number[]): number {
  const index = a.findIndex((value, i) => value !== b[i])
  return index === -1 ? 0 : a[index]! - b[index]!
}

/** The ids of the best matches, best first. */
async function findBestIds(name: string): Promise<number[]> {
  const wanted = toWords(name)
  if (wanted.length === 0) return []

  // Wide on purpose, rank() does the rest. Without the y, "berry" also finds "berries".
  // Words only have letters and digits, so there is no % or _ to escape.
  const candidates = await db.orm.public.USDAFoods
    .where((f) => and(...wanted.map((word) => f.description.ilike(`%${word.replace(/y$/, '')}%`))))
    .select('fdcId', 'description')
    .all()

  return candidates
    .flatMap(({ fdcId, description }) => {
      const score = rank(description, wanted)
      return score ? [{ fdcId, score }] : []
    })
    .sort((a, b) => compareRanks(a.score, b.score) || a.fdcId - b.fdcId)
    .slice(0, MAX_RESULTS)
    .map(({ fdcId }) => fdcId)
}

export const usdaRoutes = new Hono<AuthEnv>()
  .get(
    '/search',
    requireAuth,
    zValidator('query', searchInput),
    async (c) => {
      const ids = await findBestIds(c.req.valid('query').name)
      if (ids.length === 0) return c.json([] as z.infer<typeof searchOutput>, 200)

      const rows = await db.orm.public.USDAFoods.where((f) => f.fdcId.in(ids)).all()
      const foods = rows
        .sort((a, b) => ids.indexOf(a.fdcId) - ids.indexOf(b.fdcId))
        .map((row) => ({
          ...row,
          publicationDate: row.publicationDate?.toISOString() ?? null,
          importedAt: row.importedAt.toISOString(),
        }))
      // Throws (HTTP 500) if the table and the DTO no longer match.
      return c.json(searchOutput.parse(foods), 200)
    },
  )
  .get(
    '/barcode/:code',
    requireAuth,
    zValidator('param', barcodeInput),
    async (c) => {
      const gtin = toGtin14(c.req.valid('param').code)
      // A few barcodes are listed more than once: the newest publication wins.
      const [row] = (await db.orm.public.USDABrandedFoods.where({ gtin }).all()).sort(
        (a, b) => (b.publicationDate?.getTime() ?? 0) - (a.publicationDate?.getTime() ?? 0) || b.fdcId - a.fdcId,
      )
      const food = row
        ? { ...row, publicationDate: row.publicationDate?.toISOString() ?? null, importedAt: row.importedAt.toISOString() }
        : null
      // Throws (HTTP 500) if the table and the DTO no longer match.
      return c.json(barcodeOutput.parse(food), 200)
    },
  )
