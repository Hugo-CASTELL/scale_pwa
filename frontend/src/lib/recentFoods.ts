// The foods logged lately, to add them again from search without looking them up:
// read from the food log on this device, so they show at once, offline too.
import { useEffect, useState } from 'react'
import { useMe } from './auth'
import { transaction, type StoredEntry } from './db'
import type { Food } from './openFoodFacts'
import { isQuickAdd } from './quickAdd'

/** A food as last logged: its snapshot, and the quantity eaten then. */
export type RecentFood = { food: Food; grams: number }

/** Newest first: later time, then later created. */
function newestFirst(a: StoredEntry, b: StoredEntry): number {
  return b.time.localeCompare(a.time) || b.createdAt - a.createdAt
}

function toRecent({ code, name, brand, kcal, protein, carbs, fat, grams }: StoredEntry): RecentFood {
  return { food: { code, name, brand, kcal, protein, carbs, fat }, grams }
}

/**
 * The last `limit` different foods the user logged, newest first, each as last logged.
 * Deleted entries and quick adds are left out. Walks the user's days backwards through
 * the [userId, date] index, so only the latest days are read.
 */
export function loadRecentFoods(userId: number, limit = 30): Promise<RecentFood[]> {
  return transaction('foodLog', 'readonly', (tx) => {
    const range = IDBKeyRange.bound([userId, ''], [userId, '\uffff'])
    const req = tx.objectStore('foodLog').index('byUserDate').openCursor(range, 'prev')
    const recents = new Map<string, RecentFood>()
    // Within a date, the index orders entries by id, not by time: a date is sorted once whole.
    let day: StoredEntry[] = []

    function flushDay() {
      for (const entry of day.sort(newestFirst)) {
        if (!recents.has(entry.code)) recents.set(entry.code, toRecent(entry))
      }
      day = []
    }

    return new Promise<RecentFood[]>((resolve, reject) => {
      req.onerror = () => reject(req.error)
      req.onsuccess = () => {
        const cursor = req.result
        const entry = cursor?.value as StoredEntry | undefined
        // A new date (or the end): the previous one is complete.
        if (day.length > 0 && entry?.date !== day[0].date) {
          flushDay()
          if (recents.size >= limit) return resolve([...recents.values()].slice(0, limit))
        }
        if (!cursor || !entry) return resolve([...recents.values()].slice(0, limit))
        if (entry.deletedAt === null && !isQuickAdd(entry)) day.push(entry)
        cursor.continue()
      }
    })
  })
}

/** Lower case, without accents: "Crème" matches "creme". */
function normalize(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
}

/** The recent foods whose name or brand contains every word of the query. */
export function matchRecent(recents: RecentFood[], query: string): RecentFood[] {
  const words = normalize(query).split(/\s+/).filter(Boolean)
  return recents.filter(({ food }) => {
    const text = normalize(`${food.name} ${food.brand ?? ''}`)
    return words.every((word) => text.includes(word))
  })
}

/**
 * The signed-in user's recent foods, read once when the component mounts: the search
 * page mounts each time it opens, so it sees what was logged or synced before.
 */
export function useRecentFoods(): RecentFood[] {
  const { id: userId } = useMe()
  const [recents, setRecents] = useState<RecentFood[]>([])

  useEffect(() => {
    let cancelled = false
    loadRecentFoods(userId)
      .then((foods) => !cancelled && setRecents(foods))
      .catch((error: unknown) => console.warn('[search] could not read the recent foods', error))
    return () => {
      cancelled = true
    }
  }, [userId])

  return recents
}
