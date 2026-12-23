// Keeps the food log and the weights on this device and on the server the same. IndexedDB stays the
// source of truth for the UI: the sync runs in the background and never blocks it.
//
// One round: send the entries not synced yet (synced = 0) with the last version seen
// (the cursor), and store what the server answers: the entries changed since, from any
// device. Of two versions of an entry, the latest updatedAt wins, here as on the server.
import { SYNC_MAX_CHANGES, type FoodLogEntry, type WeightEntry } from '@scale/shared'
import { api } from './api'
import { onAuthChange, signedInUser } from './auth'
import { request, transaction, type StoredEntry, type StoredWeight } from './db'
import { onLocalWrite, refreshDays } from './foodLog'
import { onWeightWrite, refreshWeights } from './weights'

const cursorKey = (userId: number) => `syncCursor:${userId}`
const weightCursorKey = (userId: number) => `weightSyncCursor:${userId}`

/** Without what only this device needs. */
function toWire({ userId: _userId, synced: _synced, ...entry }: StoredEntry): FoodLogEntry {
  return entry
}

/** Runs rounds until nothing is left to send or receive. Returns the days that changed. */
async function syncUser(userId: number): Promise<Set<string>> {
  const changedDates = new Set<string>()
  for (;;) {
    const { sent, cursor } = await transaction(['foodLog', 'meta'], 'readonly', async (tx) => ({
      sent: await request<StoredEntry[]>(
        tx.objectStore('foodLog').index('byUserSynced').getAll(IDBKeyRange.only([userId, 0]), SYNC_MAX_CHANGES),
      ),
      cursor: (await request<number | undefined>(tx.objectStore('meta').get(cursorKey(userId)))) ?? 0,
    }))

    // A 401 also signs out (see api.ts): the entries stay here, unsent, until that user is back.
    const res = await api['food-log'].sync.$post({ json: { changes: sent.map(toWire), cursor } })
    if (!res.ok) throw new Error(`Sync failed: ${res.status}`)
    const answer = await res.json()

    await transaction(['foodLog', 'meta'], 'readwrite', async (tx) => {
      const store = tx.objectStore('foodLog')
      // Sent entries are synced, unless they changed again while the request was out:
      // then they stay at 0 and go in the next round.
      for (const entry of sent) {
        const current = await request<StoredEntry | undefined>(store.get(entry.id))
        if (current?.synced === 0 && current.updatedAt === entry.updatedAt) store.put({ ...current, synced: 1 })
      }
      for (const entry of answer.entries) {
        const current = await request<StoredEntry | undefined>(store.get(entry.id))
        if (current && (current.userId !== userId || current.updatedAt >= entry.updatedAt)) continue
        store.put({ ...entry, userId, synced: 1 } satisfies StoredEntry)
        changedDates.add(entry.date)
        if (current) changedDates.add(current.date) // Its time may have moved to another day.
      }
      tx.objectStore('meta').put(answer.cursor, cursorKey(userId))
    })

    // Done when the server has nothing more and everything waiting fit in this round.
    if (!answer.more && sent.length < SYNC_MAX_CHANGES) return changedDates
  }
}

function weightToWire({ userId: _userId, synced: _synced, ...weight }: StoredWeight): WeightEntry {
  return weight
}

/** The same rounds for weights. A weight is known by [userId, date], so nothing moves between keys. */
async function syncUserWeights(userId: number): Promise<void> {
  for (;;) {
    const { sent, cursor } = await transaction(['weights', 'meta'], 'readonly', async (tx) => ({
      sent: await request<StoredWeight[]>(
        tx.objectStore('weights').index('byUserSynced').getAll(IDBKeyRange.only([userId, 0]), SYNC_MAX_CHANGES),
      ),
      cursor: (await request<number | undefined>(tx.objectStore('meta').get(weightCursorKey(userId)))) ?? 0,
    }))

    const res = await api.weights.sync.$post({ json: { changes: sent.map(weightToWire), cursor } })
    if (!res.ok) throw new Error(`Weight sync failed: ${res.status}`)
    const answer = await res.json()

    let changed = false
    await transaction(['weights', 'meta'], 'readwrite', async (tx) => {
      const store = tx.objectStore('weights')
      for (const weight of sent) {
        const current = await request<StoredWeight | undefined>(store.get([userId, weight.date]))
        if (current?.synced === 0 && current.updatedAt === weight.updatedAt) store.put({ ...current, synced: 1 })
      }
      for (const weight of answer.entries) {
        const current = await request<StoredWeight | undefined>(store.get([userId, weight.date]))
        if (current && current.updatedAt >= weight.updatedAt) continue
        store.put({ ...weight, userId, synced: 1 } satisfies StoredWeight)
        changed = true
      }
      tx.objectStore('meta').put(answer.cursor, weightCursorKey(userId))
    })
    if (changed) refreshWeights(userId)

    if (!answer.more && sent.length < SYNC_MAX_CHANGES) return
  }
}

let running: Promise<void> | null = null
/** A sync was asked for while one was running: run again after it, for what it missed. */
let requestedAgain = false

/**
 * Syncs the signed-in user's food log and weights, unless offline. One sync at a time: asked again
 * while running, it runs once more afterwards. Never rejects: on failure (offline,
 * server down), the entries wait for the next sync.
 */
export function syncAll(): Promise<void> {
  if (running) {
    requestedAgain = true
    return running
  }
  running = (async () => {
    do {
      requestedAgain = false
      const me = signedInUser()
      if (!me || !navigator.onLine) return
      // Each on its own: a failure of one doesn't keep the other from syncing.
      const [foodLog, weights] = await Promise.allSettled([
        syncUser(me.id).then((changedDates) => refreshDays(me.id, changedDates)),
        syncUserWeights(me.id),
      ])
      if (foodLog.status === 'rejected') console.warn('[sync] food log not synced, will retry', foodLog.reason)
      if (weights.status === 'rejected') console.warn('[sync] weights not synced, will retry', weights.reason)
      if (foodLog.status === 'rejected' || weights.status === 'rejected') return
    } while (requestedAgain)
  })().finally(() => (running = null))
  return running
}

// When to sync: on sign-in (or app start, signed in), after each change here, when
// back online, and when the app comes back to the foreground (other devices may have
// logged meanwhile).
let syncedUserId: number | null = null
onAuthChange(() => {
  const userId = signedInUser()?.id ?? null
  // The auth state is set again on each revalidation: only a new user starts a sync.
  if (userId !== null && userId !== syncedUserId) void syncAll()
  syncedUserId = userId
})
onLocalWrite(() => void syncAll())
onWeightWrite(() => void syncAll())
window.addEventListener('online', () => void syncAll())
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') void syncAll()
})
