import { z } from 'zod'

/** A local calendar day, as the user lived it: "2026-12-23". */
export const localDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)

/** A local wall-clock time, "HH:MM" on 24 hours. Zero-padded, so times sort as text. */
export const localTime = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/)

const amount = z.number().nonnegative()

/**
 * A food eaten at a given time: a snapshot of the food (name and nutrition per 100 g)
 * and how much of it. Copied rather than referenced, so past days never change when a
 * source edits its data, and a day can be shown without looking anything else up.
 *
 * Created on the device (hence the UUID) and synced to the server later. Times are
 * milliseconds since 1970 from the device clock; `updatedAt` decides which copy wins
 * when two devices changed the same entry. A deleted entry is kept, with `deletedAt`
 * set, so that the deletion syncs too.
 */
export const foodLogEntry = z.object({
  id: z.uuid(),
  date: localDate,
  time: localTime,
  /** Food.code: a barcode, `usda:<fdcId>`, `quick:<uuid>`, `ai:<uuid>` or `label:<uuid>`. To find the food again. */
  code: z.string().min(1),
  name: z.string().min(1),
  brand: z.string().optional(),
  // Per 100 g, like Food. Quick adds are logged at 100 g, so these are their totals.
  kcal: amount,
  protein: amount,
  carbs: amount,
  fat: amount,
  grams: z.number().positive(),
  createdAt: z.number().int(),
  updatedAt: z.number().int(),
  deletedAt: z.number().int().nullable(),
})
export type FoodLogEntry = z.infer<typeof foodLogEntry>

/** At most this many changes per request: a device with more sends them in several. */
export const SYNC_MAX_CHANGES = 500

/**
 * A device sends what changed on it and the last version it got from the server
 * (0 the first time), and gets back what changed elsewhere since.
 */
export const foodLogSyncInput = z.object({
  changes: z.array(foodLogEntry).max(SYNC_MAX_CHANGES),
  cursor: z.number().int().nonnegative(),
})
export type FoodLogSyncInput = z.infer<typeof foodLogSyncInput>

/**
 * The entries stored since `cursor` (the device's own changes included), and the cursor
 * to send next time. `more`: there are others, ask again right away with the new cursor.
 */
export const foodLogSyncOutput = z.object({
  entries: z.array(foodLogEntry),
  cursor: z.number().int().nonnegative(),
  more: z.boolean(),
})
export type FoodLogSyncOutput = z.infer<typeof foodLogSyncOutput>
