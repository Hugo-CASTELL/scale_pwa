import { z } from 'zod'
import { localDate, SYNC_MAX_CHANGES } from './foodLog.ts'

/**
 * The user's weight on a local day. One per day: the date is the key, so logging a
 * weight on a day that has one replaces it.
 *
 * Created on the device and synced to the server later, like food log entries. Times
 * are milliseconds since 1970 from the device clock; `updatedAt` decides which copy wins
 * when two devices changed the same day. A deleted weight is kept, with `deletedAt` set,
 * so that the deletion syncs too.
 */
export const weightEntry = z.object({
  date: localDate,
  weightKg: z.number().positive().max(500),
  updatedAt: z.number().int(),
  deletedAt: z.number().int().nullable(),
})
export type WeightEntry = z.infer<typeof weightEntry>

/**
 * A device sends what changed on it and the last version it got from the server
 * (0 the first time), and gets back what changed elsewhere since. At most one change
 * per day: the date is the key.
 */
export const weightSyncInput = z.object({
  changes: z
    .array(weightEntry)
    .max(SYNC_MAX_CHANGES)
    .refine((changes) => new Set(changes.map(({ date }) => date)).size === changes.length, {
      message: 'At most one change per date',
    }),
  cursor: z.number().int().nonnegative(),
})
export type WeightSyncInput = z.infer<typeof weightSyncInput>

/**
 * The weights stored since `cursor` (the device's own changes included), and the cursor
 * to send next time. `more`: there are others, ask again right away with the new cursor.
 */
export const weightSyncOutput = z.object({
  entries: z.array(weightEntry),
  cursor: z.number().int().nonnegative(),
  more: z.boolean(),
})
export type WeightSyncOutput = z.infer<typeof weightSyncOutput>
