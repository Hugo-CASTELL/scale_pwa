// The app's IndexedDB database, hand-written (no dependency). Separate from kv.ts's
// `scale-pwa-auth`, which stays a simple key-value store for the auth cache.
import type { FoodLogEntry, PlanEntry, WeightEntry } from '@scale/shared'

const DB_NAME = 'scale-pwa'
/** Raise it to change the stores or indexes, and add a step to `upgrade`. */
const VERSION = 3

/**
 * A food log entry as kept on this device. `userId`: entries of another account stay
 * hidden and are never sent (they wait for that user to sign back in). `synced`: 0 until
 * the server has this version of the entry; a number, because IndexedDB can't index booleans.
 */
export type StoredEntry = FoodLogEntry & { userId: number; synced: 0 | 1 }

/** A weight as kept on this device: one per user and day, so [userId, date] is its key. Same fields as StoredEntry. */
export type StoredWeight = WeightEntry & { userId: number; synced: 0 | 1 }

/** A calorie plan as kept on this device: one per user and start day, so [userId, from] is its key. Same fields as StoredEntry. */
export type StoredPlan = PlanEntry & { userId: number; synced: 0 | 1 }

export type StoreName = 'foodLog' | 'weights' | 'plans' | 'meta'

/** Every key of one user in a store keyed [userId, day]: arrays sort after strings, so [userId, []] is after any day. */
export const dayKeyRange = (userId: number) => IDBKeyRange.bound([userId, ''], [userId, []])

/**
 * Creates or migrates the stores. Runs once per version, before any transaction.
 * Each `if` brings the database from one version to the next, so an old install
 * replays every step it missed.
 */
function upgrade(db: IDBDatabase, oldVersion: number) {
  if (oldVersion < 1) {
    // Entries by id. The indexes are compound keys: [userId, date] finds one user's day
    // without reading the others, [userId, synced] finds what is left to send.
    const foodLog = db.createObjectStore('foodLog', { keyPath: 'id' })
    foodLog.createIndex('byUserDate', ['userId', 'date'])
    foodLog.createIndex('byUserSynced', ['userId', 'synced'])
    // Small values under a key of our own, like the sync cursor of each user.
    db.createObjectStore('meta')
  }
  if (oldVersion < 2) {
    // Weights by [userId, date]: one per day, and a user's weights in date order.
    const weights = db.createObjectStore('weights', { keyPath: ['userId', 'date'] })
    weights.createIndex('byUserSynced', ['userId', 'synced'])
  }
  if (oldVersion < 3) {
    // Plans by [userId, from]: one per start day, and a user's plans in date order.
    const plans = db.createObjectStore('plans', { keyPath: ['userId', 'from'] })
    plans.createIndex('byUserSynced', ['userId', 'synced'])
  }
}

let dbPromise: Promise<IDBDatabase> | undefined

export function openDb(): Promise<IDBDatabase> {
  dbPromise ??= new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, VERSION)
    req.onupgradeneeded = (event) => upgrade(req.result, event.oldVersion)
    req.onsuccess = () => {
      const db = req.result
      // A newer version of the app, open in another tab, wants to upgrade: let it.
      // The next call here reopens the database.
      db.onversionchange = () => {
        db.close()
        dbPromise = undefined
      }
      resolve(db)
    }
    req.onerror = () => reject(req.error)
  })
  // Don't keep a failed open around: retry on the next call.
  dbPromise.catch(() => (dbPromise = undefined))
  return dbPromise
}

/** An IndexedDB request as a promise. */
export function request<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

/**
 * Runs `fn` in one transaction and resolves with its result once the transaction has
 * committed: after that, the data is on disk. If `fn` throws or a request fails,
 * nothing is written.
 *
 * Inside `fn`, only await `request(...)`: a transaction commits on its own as soon as
 * no request is pending, so awaiting anything else (a fetch, a timer) would end it early.
 */
export async function transaction<T>(
  stores: StoreName | StoreName[],
  mode: IDBTransactionMode,
  fn: (tx: IDBTransaction) => T | Promise<T>,
): Promise<T> {
  const db = await openDb()
  const tx = db.transaction(stores, mode)
  const committed = new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error)
    tx.onabort = () => reject(tx.error ?? new DOMException('Transaction aborted', 'AbortError'))
  })
  committed.catch(() => {}) // Handled below; avoids an "unhandled rejection" if fn throws first.

  let result: T
  try {
    result = await fn(tx)
  } catch (error) {
    try {
      tx.abort()
    } catch {
      // Already finished.
    }
    throw error
  }
  await committed
  return result
}
