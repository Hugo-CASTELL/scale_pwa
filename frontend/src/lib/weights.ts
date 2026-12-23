// The user's weights on this device, one per day. IndexedDB is the source of truth, like
// the food log (foodLog.ts); sync.ts sends the changes to the server.
import { signedInUser } from './auth'
import { request, transaction, type StoredWeight } from './db'

/** Called after each write of this device is on disk: the sync sends it. */
const writeListeners = new Set<() => void>()

function currentUserId(): number {
  const me = signedInUser()
  if (!me) throw new Error('Not signed in')
  return me.id
}

/**
 * What the weight dialog shows for a day: the weight already logged that day, else the
 * latest one logged before it (a hint of what to type). Deleted weights don't count.
 */
export async function weightHint(date: string): Promise<{ logged: number | null; previous: number | null }> {
  const userId = currentUserId()
  return transaction('weights', 'readonly', async (tx) => {
    const store = tx.objectStore('weights')
    const day = await request<StoredWeight | undefined>(store.get([userId, date]))
    if (day && day.deletedAt === null) return { logged: day.weightKg, previous: null }

    // Walk back from the day before, newest first (keys are [userId, date] and dates sort
    // as text), skipping deleted days. The same request fires again after each continue().
    const req = store.openCursor(IDBKeyRange.bound([userId, ''], [userId, date], false, true), 'prev')
    for (let cursor = await request(req); cursor; cursor = await request(req)) {
      const weight = cursor.value as StoredWeight
      if (weight.deletedAt === null) return { logged: null, previous: weight.weightKg }
      cursor.continue()
    }
    return { logged: null, previous: null }
  })
}

let persistenceAsked = false

/** Asks the browser not to delete our data when the disk is low (see foodLog.ts). */
function askPersistence() {
  if (persistenceAsked) return
  persistenceAsked = true
  navigator.storage?.persist?.().catch(() => {})
}

/** Saves the weight of a day. A day has one weight: this replaces the one already there. */
export async function logWeight(date: string, weightKg: number): Promise<void> {
  const userId = currentUserId()
  const weight: StoredWeight = { date, weightKg, updatedAt: Date.now(), deletedAt: null, userId, synced: 0 }
  await transaction('weights', 'readwrite', (tx) => {
    tx.objectStore('weights').put(weight)
  })
  askPersistence()
  writeListeners.forEach((fn) => fn())
}

/** Marks a day's weight as deleted. It stays on disk with `deletedAt` set, so the deletion can sync. */
export async function deleteWeight(date: string): Promise<void> {
  const userId = currentUserId()
  const now = Date.now()
  await transaction('weights', 'readwrite', async (tx) => {
    const store = tx.objectStore('weights')
    const weight = await request<StoredWeight | undefined>(store.get([userId, date]))
    if (!weight || weight.deletedAt !== null) return
    store.put({ ...weight, deletedAt: now, updatedAt: now, synced: 0 } satisfies StoredWeight)
  })
  writeListeners.forEach((fn) => fn())
}

/** Calls `fn` after each log or delete made on this device, once it is on disk. */
export function onWeightWrite(fn: () => void): () => void {
  writeListeners.add(fn)
  return () => writeListeners.delete(fn)
}
