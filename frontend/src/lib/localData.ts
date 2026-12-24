// All of one user's data on this device, at once: to export it (GDPR portability) or to
// wipe it once the account is deleted.
import type { FoodLogEntry, WeightEntry } from '@scale/shared'
import { request, transaction, type StoredEntry, type StoredWeight } from './db'

const foodLogRange = (userId: number) => IDBKeyRange.bound([userId, ''], [userId, '\uffff'])
/** Arrays sort after strings, so [userId, []] is after any date. */
const weightsRange = (userId: number) => IDBKeyRange.bound([userId, ''], [userId, []])
/** The sync cursors in `meta` (see sync.ts). */
const metaKeys = (userId: number) => [`syncCursor:${userId}`, `weightSyncCursor:${userId}`]

export type ExportedData = {
  exportedAt: string
  email: string
  /** Oldest first. Without deleted entries. */
  foodLog: Omit<FoodLogEntry, 'deletedAt'>[]
  weights: Omit<WeightEntry, 'deletedAt'>[]
}

/** The user's food log and weights as kept on this device, without what only the device needs. */
export async function readUserData(userId: number, email: string): Promise<ExportedData> {
  const { entries, weights } = await transaction(['foodLog', 'weights'], 'readonly', async (tx) => ({
    entries: await request<StoredEntry[]>(tx.objectStore('foodLog').index('byUserDate').getAll(foodLogRange(userId))),
    weights: await request<StoredWeight[]>(tx.objectStore('weights').getAll(weightsRange(userId))),
  }))
  return {
    exportedAt: new Date().toISOString(),
    email,
    foodLog: entries
      .filter((entry) => entry.deletedAt === null)
      .sort((a, b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time) || a.createdAt - b.createdAt)
      .map(({ userId: _userId, synced: _synced, deletedAt: _deletedAt, ...entry }) => entry),
    weights: weights
      .filter((weight) => weight.deletedAt === null)
      .map(({ userId: _userId, synced: _synced, deletedAt: _deletedAt, ...weight }) => weight),
  }
}

/** Removes every trace of the user from this device's database: entries, weights, sync cursors. */
export async function clearUserData(userId: number): Promise<void> {
  await transaction(['foodLog', 'weights', 'meta'], 'readwrite', async (tx) => {
    const foodLog = tx.objectStore('foodLog')
    const ids = await request(foodLog.index('byUserDate').getAllKeys(foodLogRange(userId)))
    for (const id of ids) foodLog.delete(id)
    tx.objectStore('weights').delete(weightsRange(userId))
    for (const key of metaKeys(userId)) tx.objectStore('meta').delete(key)
  })
}
