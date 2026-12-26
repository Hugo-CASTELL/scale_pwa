// Keeps the food log, the weights and the plans on this device and on the server the same. IndexedDB stays the
// source of truth for the UI: the sync runs in the background and never blocks it.
//
// One round: send the entries not synced yet (synced = 0) with the last version seen
// (the cursor), and store what the server answers: the entries changed since, from any
// device. Of two versions of an entry, the latest updatedAt wins, here as on the server.
import { SYNC_MAX_CHANGES, type FoodLogEntry, type PlanEntry, type WeightEntry } from '@scale/shared'
import { api } from './api'
import { hasCurrentConsent, onAuthChange, signedInUser } from './auth'
import { request, transaction, type StoredEntry, type StoredPlan, type StoredWeight } from './db'
import { onLocalWrite, refreshDays } from './foodLog'
import { onPlanWrite, refreshPlans } from './plans'
import { onWeightWrite, refreshWeights } from './weights'

const cursorKey = (userId: number) => `syncCursor:${userId}`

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

/** A store keyed [userId, day]: weights by `date`, plans by `from`. Nothing moves between keys. */
type DayStore<Stored, Wire> = {
  store: 'weights' | 'plans'
  cursorKey: (userId: number) => string
  dayOf: (entry: Wire) => string
  /** Sends the changes, and returns the server's answer or throws. */
  post: (json: { changes: Wire[]; cursor: number }) => Promise<{ entries: Wire[]; cursor: number; more: boolean }>
  toWire: (stored: Stored) => Wire
  refresh: (userId: number) => void
}

/** The same rounds as syncUser, for a store keyed by day. */
async function syncDays<Stored extends { synced: 0 | 1; updatedAt: number }, Wire extends { updatedAt: number }>(
  userId: number,
  { store: name, cursorKey: keyOf, dayOf, post, toWire: wire, refresh }: DayStore<Stored, Wire>,
): Promise<void> {
  for (;;) {
    const { sent, cursor } = await transaction([name, 'meta'], 'readonly', async (tx) => ({
      sent: await request<Stored[]>(
        tx.objectStore(name).index('byUserSynced').getAll(IDBKeyRange.only([userId, 0]), SYNC_MAX_CHANGES),
      ),
      cursor: (await request<number | undefined>(tx.objectStore('meta').get(keyOf(userId)))) ?? 0,
    }))

    const changes = sent.map(wire)
    const answer = await post({ changes, cursor })

    let changed = false
    await transaction([name, 'meta'], 'readwrite', async (tx) => {
      const store = tx.objectStore(name)
      for (const entry of changes) {
        const current = await request<Stored | undefined>(store.get([userId, dayOf(entry)]))
        if (current?.synced === 0 && current.updatedAt === entry.updatedAt) store.put({ ...current, synced: 1 })
      }
      for (const entry of answer.entries) {
        const current = await request<Stored | undefined>(store.get([userId, dayOf(entry)]))
        if (current && current.updatedAt >= entry.updatedAt) continue
        store.put({ ...entry, userId, synced: 1 })
        changed = true
      }
      tx.objectStore('meta').put(answer.cursor, keyOf(userId))
    })
    if (changed) refresh(userId)

    if (!answer.more && sent.length < SYNC_MAX_CHANGES) return
  }
}

const WEIGHTS: DayStore<StoredWeight, WeightEntry> = {
  store: 'weights',
  cursorKey: (userId) => `weightSyncCursor:${userId}`,
  dayOf: (weight) => weight.date,
  post: async (json) => {
    const res = await api.weights.sync.$post({ json })
    if (!res.ok) throw new Error(`Weight sync failed: ${res.status}`)
    return res.json()
  },
  toWire: ({ userId: _userId, synced: _synced, ...weight }) => weight,
  refresh: refreshWeights,
}

const PLANS: DayStore<StoredPlan, PlanEntry> = {
  store: 'plans',
  cursorKey: (userId) => `planSyncCursor:${userId}`,
  dayOf: (plan) => plan.from,
  post: async (json) => {
    const res = await api.plans.sync.$post({ json })
    if (!res.ok) throw new Error(`Plan sync failed: ${res.status}`)
    return res.json()
  },
  toWire: ({ userId: _userId, synced: _synced, ...plan }) => plan,
  refresh: refreshPlans,
}

type Part = 'foodLog' | 'weights' | 'plans'
const ALL: Part[] = ['foodLog', 'weights', 'plans']

let running: Promise<void> | null = null
/** What was asked for while a sync was running: synced after it, for what it missed. */
const pending = new Set<Part>()

/**
 * Syncs the signed-in user's food log, weights and plans (or only `parts`), unless offline.
 * One sync at a time: asked again while running, it runs once more afterwards. Never
 * rejects: on failure (offline, server down), the entries wait for the next sync.
 */
export function syncAll(parts: Part[] = ALL): Promise<void> {
  parts.forEach((part) => pending.add(part))
  if (running) return running
  running = (async () => {
    while (pending.size > 0) {
      const me = signedInUser()
      if (!me || !navigator.onLine) return
      const todo = [...pending]
      pending.clear()
      // Each on its own: a failure of one doesn't keep the others from syncing. Plans wait,
      // on this device, for the consent that names them (the server refuses them before).
      const run: Record<Part, () => Promise<void>> = {
        foodLog: () => syncUser(me.id).then((changedDates) => refreshDays(me.id, changedDates)),
        weights: () => syncDays(me.id, WEIGHTS),
        plans: () => (hasCurrentConsent(me) ? syncDays(me.id, PLANS) : Promise.resolve()),
      }
      const results = await Promise.allSettled(todo.map((part) => run[part]()))
      results.forEach((result, i) => {
        if (result.status === 'rejected') console.warn(`[sync] ${todo[i]} not synced, will retry`, result.reason)
      })
      if (results.some((result) => result.status === 'rejected')) return
    }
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
onLocalWrite(() => void syncAll(['foodLog']))
onWeightWrite(() => void syncAll(['weights']))
onPlanWrite(() => void syncAll(['plans']))
window.addEventListener('online', () => void syncAll())
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') void syncAll()
})
