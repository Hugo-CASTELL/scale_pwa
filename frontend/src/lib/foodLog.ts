// The food log on this device. IndexedDB is the source of truth; the days already read
// are also kept in memory, so the UI shows a change at once, before it is on disk
// (optimistic update), and switching back to a day doesn't read it again.
import { useEffect, useSyncExternalStore } from 'react'
import type { FoodLogEntry } from '@scale/shared'
import { signedInUser, useMe } from './auth'
import { request, transaction, type StoredEntry } from './db'

/** What the caller gives to log a food: the rest (id, times) is filled in here. */
export type NewEntry = Omit<FoodLogEntry, 'id' | 'createdAt' | 'updatedAt' | 'deletedAt'>

/** A day read from disk: its entries that aren't deleted, in time order; or the read failed. */
export type Day = { status: 'ready'; entries: FoodLogEntry[] } | { status: 'error' } | { status: 'loading' }

/** Same object every time: React compares snapshots by identity. */
const LOADING: Day = { status: 'loading' }

/** Days read so far, by `dayKey`. A day missing here is not read yet. */
const days = new Map<string, Day>()
/** Reads in progress, so that two components asking for the same day share one read. */
const loading = new Map<string, Promise<void>>()
const subscribers = new Set<() => void>()
/** Called after each write of this device is on disk: the sync sends it. */
const writeListeners = new Set<() => void>()
/**
 * Counts the writes started. A read that began before a write may miss it: if this
 * changed while reading, the result is thrown away and the day is read again.
 */
let writeCount = 0

const dayKey = (userId: number, date: string) => `${userId}:${date}`

function setDay(key: string, day: Day) {
  days.set(key, day)
  subscribers.forEach((fn) => fn())
}

/** The entries of a day in memory, if it was read successfully. */
function entriesOf(key: string): FoodLogEntry[] | undefined {
  const day = days.get(key)
  return day?.status === 'ready' ? day.entries : undefined
}

function byTime(a: FoodLogEntry, b: FoodLogEntry): number {
  return a.time.localeCompare(b.time) || a.createdAt - b.createdAt
}

/** Without what only this device needs, and without deleted entries. */
function visible(entries: StoredEntry[]): FoodLogEntry[] {
  return entries
    .filter((entry) => entry.deletedAt === null)
    .map(({ userId: _userId, synced: _synced, ...entry }) => entry)
    .sort(byTime)
}

function currentUserId(): number {
  const me = signedInUser()
  if (!me) throw new Error('Not signed in')
  return me.id
}

/** Reads a day from IndexedDB into memory: only that user's entries of that date, through the index. */
function loadDay(userId: number, date: string): Promise<void> {
  const key = dayKey(userId, date)
  let promise = loading.get(key)
  if (!promise) {
    promise = (async () => {
      for (;;) {
        const writesBefore = writeCount
        const entries = await transaction('foodLog', 'readonly', (tx) =>
          request<StoredEntry[]>(
            tx.objectStore('foodLog').index('byUserDate').getAll(IDBKeyRange.only([userId, date])),
          ),
        )
        if (writeCount === writesBefore) return setDay(key, { status: 'ready', entries: visible(entries) })
      }
    })()
      .catch((error: unknown) => {
        setDay(key, { status: 'error' })
        throw error
      })
      .finally(() => loading.delete(key))
    loading.set(key, promise)
  }
  return promise
}

/** After a failed write: the memory shows changes that aren't on disk. Read the user's days again. */
async function rollback(userId: number) {
  writeCount++
  const prefix = `${userId}:`
  const dates = [...days.keys()].filter((key) => key.startsWith(prefix)).map((key) => key.slice(prefix.length))
  await Promise.allSettled(dates.map((date) => loadDay(userId, date)))
}

let persistenceAsked = false

/**
 * Asks the browser not to delete our data when the disk is low. Chrome and Safari answer
 * on their own (an installed PWA usually gets it); Firefox asks the user. Once is enough.
 */
function askPersistence() {
  if (persistenceAsked) return
  persistenceAsked = true
  navigator.storage?.persist?.().catch(() => {})
}

/** Saves foods eaten, in one transaction: all of them are logged, or none. */
export async function logFoods(items: NewEntry[]): Promise<void> {
  const userId = currentUserId()
  const now = Date.now()
  const entries: StoredEntry[] = items.map((item) => ({
    ...item,
    id: crypto.randomUUID(),
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
    userId,
    synced: 0,
  }))

  writeCount++
  // Shown at once in the days already in memory. A day not read yet will find them on disk.
  for (const date of new Set(entries.map((entry) => entry.date))) {
    const key = dayKey(userId, date)
    const day = entriesOf(key)
    if (day) {
      const added = visible(entries.filter((entry) => entry.date === date))
      setDay(key, { status: 'ready', entries: [...day, ...added].sort(byTime) })
    }
  }

  try {
    await transaction('foodLog', 'readwrite', (tx) => {
      const store = tx.objectStore('foodLog')
      for (const entry of entries) store.put(entry)
    })
  } catch (error) {
    await rollback(userId)
    throw error
  }
  askPersistence()
  writeListeners.forEach((fn) => fn())
}

/** Marks an entry as deleted. It stays on disk with `deletedAt` set, so the deletion can sync. */
export async function deleteEntry(id: string): Promise<void> {
  const userId = currentUserId()
  const now = Date.now()

  writeCount++
  for (const key of days.keys()) {
    const day = entriesOf(key)
    if (key.startsWith(`${userId}:`) && day?.some((entry) => entry.id === id)) {
      setDay(key, { status: 'ready', entries: day.filter((entry) => entry.id !== id) })
    }
  }

  try {
    await transaction('foodLog', 'readwrite', async (tx) => {
      const store = tx.objectStore('foodLog')
      const entry = await request<StoredEntry | undefined>(store.get(id))
      if (!entry || entry.userId !== userId || entry.deletedAt !== null) return
      store.put({ ...entry, deletedAt: now, updatedAt: now, synced: 0 } satisfies StoredEntry)
    })
  } catch (error) {
    await rollback(userId)
    throw error
  }
  writeListeners.forEach((fn) => fn())
}

/** What can change in a logged entry. All three are given, changed or not. */
export type EntryChanges = Pick<FoodLogEntry, 'date' | 'time' | 'grams'>

/**
 * Changes the quantity, day or time of an entry. A new date moves it to another day: out of
 * the old one, into the new one if that day is in memory (otherwise it finds it on disk).
 */
export async function updateEntry(id: string, changes: EntryChanges): Promise<void> {
  const userId = currentUserId()
  const now = Date.now()

  writeCount++
  for (const key of days.keys()) {
    const day = entriesOf(key)
    const entry = key.startsWith(`${userId}:`) ? day?.find((entry) => entry.id === id) : undefined
    if (!day || !entry) continue
    const edited: FoodLogEntry = { ...entry, ...changes, updatedAt: now }
    setDay(key, { status: 'ready', entries: day.filter((entry) => entry.id !== id) })
    // Read after the line above: on the same day, it is the list without the old copy.
    const target = dayKey(userId, edited.date)
    const targetDay = entriesOf(target)
    if (targetDay) setDay(target, { status: 'ready', entries: [...targetDay, edited].sort(byTime) })
    break
  }

  try {
    await transaction('foodLog', 'readwrite', async (tx) => {
      const store = tx.objectStore('foodLog')
      const entry = await request<StoredEntry | undefined>(store.get(id))
      if (!entry || entry.userId !== userId || entry.deletedAt !== null) return
      store.put({ ...entry, ...changes, updatedAt: now, synced: 0 } satisfies StoredEntry)
    })
  } catch (error) {
    await rollback(userId)
    throw error
  }
  writeListeners.forEach((fn) => fn())
}

/** Calls `fn` after each log, edit or delete made on this device, once it is on disk. */
export function onLocalWrite(fn: () => void): () => void {
  writeListeners.add(fn)
  return () => writeListeners.delete(fn)
}

/** Some days changed on disk without going through here (the sync): read again those in memory. */
export async function refreshDays(userId: number, dates: Iterable<string>): Promise<void> {
  writeCount++ // A read in progress may have missed the change.
  const cached = [...new Set(dates)].filter((date) => days.has(dayKey(userId, date)))
  await Promise.allSettled(cached.map((date) => loadDay(userId, date)))
}

function subscribe(fn: () => void) {
  subscribers.add(fn)
  return () => subscribers.delete(fn)
}

/** The signed-in user's day: loading until read from disk, then its entries in time order. */
export function useDay(date: string): Day {
  const { id: userId } = useMe()
  const key = dayKey(userId, date)
  const day = useSyncExternalStore(subscribe, () => days.get(key) ?? LOADING)

  useEffect(() => {
    if (!days.has(key)) {
      loadDay(userId, date).catch((error: unknown) => console.warn('[foodLog] could not read the day', error))
    }
  }, [key, userId, date])

  return day
}
