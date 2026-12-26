// All of one user's data on this device, at once: to export it (GDPR portability) or to
// wipe it once the account is deleted.
import type { FoodLogEntry, PlanEntry, WeightEntry } from '@scale/shared'
import { dayKeyRange, request, transaction, type StoredEntry, type StoredPlan, type StoredWeight } from './db'

const foodLogRange = (userId: number) => IDBKeyRange.bound([userId, ''], [userId, '\uffff'])
/** The sync cursors in `meta` (see sync.ts). */
const metaKeys = (userId: number) => [`syncCursor:${userId}`, `weightSyncCursor:${userId}`, `planSyncCursor:${userId}`]

export type ExportedData = {
  exportedAt: string
  email: string
  /** Oldest first. Without deleted entries. */
  foodLog: Omit<FoodLogEntry, 'deletedAt'>[]
  weights: Omit<WeightEntry, 'deletedAt'>[]
  plans: Omit<PlanEntry, 'deletedAt'>[]
}

/** The user's food log, weights and plans as kept on this device, without what only the device needs. */
export async function readUserData(userId: number, email: string): Promise<ExportedData> {
  const { entries, weights, plans } = await transaction(['foodLog', 'weights', 'plans'], 'readonly', async (tx) => ({
    entries: await request<StoredEntry[]>(tx.objectStore('foodLog').index('byUserDate').getAll(foodLogRange(userId))),
    weights: await request<StoredWeight[]>(tx.objectStore('weights').getAll(dayKeyRange(userId))),
    plans: await request<StoredPlan[]>(tx.objectStore('plans').getAll(dayKeyRange(userId))),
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
    plans: plans
      .filter((plan) => plan.deletedAt === null)
      .map(({ userId: _userId, synced: _synced, deletedAt: _deletedAt, ...plan }) => plan),
  }
}

/** Removes every trace of the user from this device's database: entries, weights, plans, sync cursors. */
export async function clearUserData(userId: number): Promise<void> {
  await transaction(['foodLog', 'weights', 'plans', 'meta'], 'readwrite', async (tx) => {
    const foodLog = tx.objectStore('foodLog')
    const ids = await request(foodLog.index('byUserDate').getAllKeys(foodLogRange(userId)))
    for (const id of ids) foodLog.delete(id)
    tx.objectStore('weights').delete(dayKeyRange(userId))
    tx.objectStore('plans').delete(dayKeyRange(userId))
    for (const key of metaKeys(userId)) tx.objectStore('meta').delete(key)
  })
}
