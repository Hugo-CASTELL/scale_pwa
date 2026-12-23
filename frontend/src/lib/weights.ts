// The user's weights on this device, one per day. IndexedDB is the source of truth, like
// the food log (foodLog.ts); sync.ts sends the changes to the server.
import { useEffect, useSyncExternalStore } from 'react'
import { signedInUser, useMe } from './auth'
import { request, transaction, type StoredWeight } from './db'

/** A logged weight, as the UI shows it. */
export type Weight = { date: string; weightKg: number }

/** All of a user's weights, oldest first, once read from disk; or the read failed. */
export type Weights = { status: 'ready'; weights: Weight[] } | { status: 'error' } | { status: 'loading' }

/** Same object every time: React compares snapshots by identity. */
const LOADING: Weights = { status: 'loading' }

/** Called after each write of this device is on disk: the sync sends it. */
const writeListeners = new Set<() => void>()

function currentUserId(): number {
  const me = signedInUser()
  if (!me) throw new Error('Not signed in')
  return me.id
}

// A user logs one weight a day, about 365 a year: all of them are read at once and kept
// in memory, and read again whole after a change.
const cache = new Map<number, Weights>()
const subscribers = new Set<() => void>()
/**
 * Counts the changes on disk. A read that began before a change may miss it: if this
 * moved while reading, the result is thrown away and the weights are read again.
 */
let changeCount = 0

/** Every key of one user: arrays sort after strings, so [userId, []] is after any date. */
const userRange = (userId: number) => IDBKeyRange.bound([userId, ''], [userId, []])

async function loadWeights(userId: number): Promise<void> {
  try {
    for (;;) {
      const changesBefore = changeCount
      const stored = await transaction('weights', 'readonly', (tx) =>
        request<StoredWeight[]>(tx.objectStore('weights').getAll(userRange(userId))),
      )
      if (changeCount !== changesBefore) continue
      const weights = stored
        .filter((weight) => weight.deletedAt === null)
        .map(({ date, weightKg }) => ({ date, weightKg }))
      cache.set(userId, { status: 'ready', weights })
      break
    }
  } catch (error) {
    cache.set(userId, { status: 'error' })
    console.warn('[weights] could not read the weights', error)
  }
  subscribers.forEach((fn) => fn())
}

/** The user's weights changed on disk (here or by the sync): read them again if shown. */
export function refreshWeights(userId: number): void {
  changeCount++
  if (cache.has(userId)) void loadWeights(userId)
}

function subscribe(fn: () => void) {
  subscribers.add(fn)
  return () => subscribers.delete(fn)
}

/** The signed-in user's weights, oldest first: loading until read from disk. */
export function useWeights(): Weights {
  const { id: userId } = useMe()
  const weights = useSyncExternalStore(subscribe, () => cache.get(userId) ?? LOADING)

  useEffect(() => {
    if (!cache.has(userId)) {
      cache.set(userId, LOADING)
      void loadWeights(userId)
    }
  }, [userId])

  return weights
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
  refreshWeights(userId)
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
  refreshWeights(userId)
  writeListeners.forEach((fn) => fn())
}

/** Calls `fn` after each log or delete made on this device, once it is on disk. */
export function onWeightWrite(fn: () => void): () => void {
  writeListeners.add(fn)
  return () => writeListeners.delete(fn)
}
