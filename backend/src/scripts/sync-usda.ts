/**
 * Keeps USDAFoods in line with the datasets published by USDA FoodData Central.
 * Run daily by cron (see ../../crontab): does nothing unless a new release is out.
 *
 *   pnpm usda:sync            import the releases we don't have yet
 *   pnpm usda:sync --force    import again, e.g. after changing what we keep below
 */
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { createWriteStream } from 'node:fs'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createInterface } from 'node:readline'
import { pipeline } from 'node:stream/promises'
import { parseArgs } from 'node:util'
import { z } from 'zod'
import { db } from '../prisma/db.js'

const DOWNLOADS_URL = 'https://fdc.nal.usda.gov/download-datasets'
const PAGE_TIMEOUT_MS = 60_000
const DOWNLOAD_TIMEOUT_MS = 15 * 60_000
/** Postgres accepts at most 65535 values per statement, and a food has about 45. */
const INSERT_BATCH = 500

/** `slug` is the name of the dataset in its files: FoodData_Central_<slug>_json_<date>.zip */
const DATASETS = [
  { dataType: 'Foundation', slug: 'foundation_food' }, // Two releases a year.
  { dataType: 'SR Legacy', slug: 'sr_legacy_food' }, // Final release in 2018, far more foods.
]
type Dataset = (typeof DATASETS)[number]

/** Prepared foods, which are not ingredients. "Sweets" stays: it has sugar and honey. */
const SKIPPED_CATEGORIES = new Set([
  'American Indian/Alaska Native Foods',
  'Baby Foods',
  'Baked Products',
  'Fast Foods',
  'Meals, Entrees, and Side Dishes',
  'Restaurant Foods',
  'Snacks',
  'Soups, Sauces, and Gravies',
])

/** Our columns, and the USDA nutrient numbers to read them from, in order of preference. */
const NUTRIENTS = {
  kcal: ['208', '958', '957'],
  protein: ['203'],
  carbs: ['205'],
  fat: ['204'],
  fiber: ['291'],
  sugars: ['269', '269.3'],
  starch: ['209'],
  water: ['255'],
  ash: ['207'],
  saturatedFat: ['606'],
  monounsaturatedFat: ['645'],
  polyunsaturatedFat: ['646'],
  transFat: ['605'],
  cholesterol: ['601'],
  calcium: ['301'],
  iron: ['303'],
  magnesium: ['304'],
  phosphorus: ['305'],
  potassium: ['306'],
  sodium: ['307'],
  zinc: ['309'],
  copper: ['312'],
  manganese: ['315'],
  selenium: ['317'],
  vitaminA: ['320'],
  vitaminC: ['401'],
  vitaminD: ['328'],
  vitaminE: ['323'],
  vitaminK: ['430'],
  vitaminB1: ['404'],
  vitaminB2: ['405'],
  vitaminB3: ['406'],
  vitaminB5: ['410'],
  vitaminB6: ['415'],
  vitaminB9: ['417'],
  vitaminB12: ['418'],
  choline: ['421'],
} as const
type Nutrient = keyof typeof NUTRIENTS

const foodSchema = z.object({
  fdcId: z.number().int(),
  ndbNumber: z.number().int().optional(),
  description: z.string().trim().min(1),
  scientificName: z.string().trim().optional(),
  foodCategory: z.object({ description: z.string() }),
  publicationDate: z.string().regex(/^\d{1,2}\/\d{1,2}\/\d{4}$/).optional(), // 4/1/2019
  foodNutrients: z.array(z.object({ nutrient: z.object({ number: z.string() }), amount: z.number().optional() })),
})
type UsdaFood = z.infer<typeof foodSchema>

function parseDate(text: string): Date {
  const [month, day, year] = text.split('/').map(Number) as [number, number, number]
  return new Date(Date.UTC(year, month - 1, day))
}

function toRow(food: UsdaFood, dataType: string, importedAt: Date) {
  const amounts = new Map(food.foodNutrients.map(({ nutrient, amount }) => [nutrient.number, amount]))
  const nutrients = Object.fromEntries(
    Object.entries(NUTRIENTS).map(([column, numbers]) => [
      column,
      // Null, not 0: the USDA has no value.
      numbers.map((number) => amounts.get(number)).find((amount) => amount !== undefined) ?? null,
    ]),
  ) as Record<Nutrient, number | null>

  return {
    fdcId: food.fdcId,
    ndbNumber: food.ndbNumber ?? null,
    description: food.description,
    scientificName: food.scientificName || null,
    dataType,
    category: food.foodCategory.description,
    publicationDate: food.publicationDate ? parseDate(food.publicationDate) : null,
    importedAt,
    ...nutrients,
  }
}
type Row = ReturnType<typeof toRow>

/** The URL of the latest release of a dataset. The USDA has no index of them but this page. */
function findLatest(page: string, { slug }: Dataset): URL {
  const links = page.match(new RegExp(`/fdc-datasets/FoodData_Central_${slug}_json_\\d{4}-\\d{2}(-\\d{2})?\\.zip`, 'g'))
  const latest = links?.sort().at(-1) // Dates are year first, so this is the newest.
  if (!latest) throw new Error(`No ${slug} dataset on ${DOWNLOADS_URL}: has the page changed?`)
  return new URL(latest, DOWNLOADS_URL)
}

async function get(url: string | URL, timeoutMs: number): Promise<Response> {
  const res = await fetch(url, { signal: AbortSignal.timeout(timeoutMs) })
  if (!res.ok) throw new Error(`${url} answered ${res.status}`)
  return res
}

/**
 * Reads the foods we keep from a zipped dataset. It is over 200 MB of JSON, but with one
 * food per line, so we never hold more than one. Anything unexpected throws.
 */
async function readFoods(zip: string, { dataType }: Dataset): Promise<Row[]> {
  const unzip = spawn('unzip', ['-p', zip], { stdio: ['ignore', 'pipe', 'inherit'] })
  const closed = once(unzip, 'close')
  closed.catch(() => {}) // Reported below, once the lines are read.

  const importedAt = new Date()
  const rows: Row[] = []
  let isComplete = false
  for await (const line of createInterface({ input: unzip.stdout })) {
    const text = line.trim()
    if (text.endsWith(']}') && !text.endsWith(']},')) isComplete = true
    if (!text.startsWith('{"foodClass"')) {
      if (/^(\{"\w+": ?\[|\]\}?|\})?$/.test(text)) continue // Around the list.
      throw new Error(`Unexpected line in the ${dataType} dataset: ${text.slice(0, 80)}`)
    }
    // The last food is followed by the end of the list, the others by a comma.
    const json = text.endsWith(',') ? text.slice(0, -1) : text.replace(/\]\}$/, '')
    const food = foodSchema.parse(JSON.parse(json))
    if (!SKIPPED_CATEGORIES.has(food.foodCategory.description)) rows.push(toRow(food, dataType, importedAt))
  }

  const [code] = await closed
  if (code !== 0) throw new Error(`unzip failed with code ${code}`)
  if (!isComplete || rows.length === 0) throw new Error(`The ${dataType} dataset is empty or cut short`)
  return rows
}

/** Adds, updates and removes foods to match the release. All or nothing. */
async function save(rows: Row[], { dataType }: Dataset, file: string) {
  return db.transaction(async (tx) => {
    const foods = tx.orm.public.USDAFoods
    const existing = new Set((await foods.where({ dataType }).select('fdcId').all()).map(({ fdcId }) => fdcId))
    const added = rows.filter(({ fdcId }) => !existing.has(fdcId))
    const updated = rows.filter(({ fdcId }) => existing.has(fdcId))
    const published = new Set(rows.map(({ fdcId }) => fdcId))
    const removed = [...existing].filter((fdcId) => !published.has(fdcId))

    for (let i = 0; i < added.length; i += INSERT_BATCH) {
      await foods.createAndCount(added.slice(i, i + INSERT_BATCH))
    }
    for (const { fdcId, ...values } of updated) await foods.where({ fdcId }).update(values)
    for (const fdcId of removed) await foods.where({ fdcId }).delete()

    const importedAt = new Date()
    await tx.orm.public.USDADataset.upsert({
      create: { dataType, file, importedAt },
      update: { file, importedAt },
      conflictOn: { dataType },
    })
    return { added: added.length, updated: updated.length, removed: removed.length }
  })
}

async function sync(page: string, dataset: Dataset, force: boolean) {
  const { dataType } = dataset
  const url = findLatest(page, dataset)
  const file = url.pathname.split('/').at(-1)!

  const current = await db.orm.public.USDADataset.where({ dataType }).first()
  if (current?.file === file && !force) {
    console.log(`[usda] ${dataType}: up to date (${file})`)
    return
  }

  console.log(`[usda] ${dataType}: importing ${file}...`)
  const dir = await mkdtemp(join(tmpdir(), 'usda-'))
  try {
    const zip = join(dir, 'dataset.zip')
    const { body } = await get(url, DOWNLOAD_TIMEOUT_MS)
    if (!body) throw new Error(`${url} is empty`)
    await pipeline(body, createWriteStream(zip))

    const { added, updated, removed } = await save(await readFoods(zip, dataset), dataset, file)
    console.log(`[usda] ${dataType}: ${added} added, ${updated} updated, ${removed} removed`)
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
}

try {
  const { values } = parseArgs({ options: { force: { type: 'boolean', default: false } } })
  const page = await (await get(DOWNLOADS_URL, PAGE_TIMEOUT_MS)).text()
  for (const dataset of DATASETS) {
    try {
      await sync(page, dataset, values.force)
    } catch (error) {
      // The other dataset may still work. Nothing was saved, so cron tries again tomorrow.
      console.error(`[usda] ${dataset.dataType}: failed`, error)
      process.exitCode = 1
    }
  }
} catch (error) {
  console.error('[usda] failed', error)
  process.exitCode = 1
} finally {
  await db.close()
}
