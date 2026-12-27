// The user's calorie plans on this device, one per start day. IndexedDB is the source of truth,
// like the weights (weights.ts); sync.ts sends the changes to the server.
import { useEffect, useSyncExternalStore } from 'react'
import { computePlan, goalStartOf, planData, type PlanData, type PlanResult } from '@scale/shared'
import { signedInUser, useMe } from './auth'
import { dayKeyRange, request, transaction, type StoredPlan } from './db'
import { thisYear, todayLocal } from './logTime'

/** A plan, as the UI shows it: in force from `from` until the next one starts. */
export type Plan = { from: string; data: PlanData; result: PlanResult }

/** A plan, or a stop: no goal from `from` until the next plan. */
export type PlanPeriod = Plan | Stop
type Stop = { from: string; data: null; result: null }

/** All of a user's plans and stops, oldest first, once read from disk; or the read failed. */
export type Plans = { status: 'ready'; plans: PlanPeriod[] } | { status: 'error' } | { status: 'loading' }

/** Same object every time: React compares snapshots by identity. */
const LOADING: Plans = { status: 'loading' }

/** Called after each write of this device is on disk: the sync sends it. */
const writeListeners = new Set<() => void>()

function currentUserId(): number {
  const me = signedInUser()
  if (!me) throw new Error('Not signed in')
  return me.id
}

// A new plan now and then, a few a year: all of them are read at once and kept in memory.
const cache = new Map<number, Plans>()
const subscribers = new Set<() => void>()
/** Counts the changes on disk, so that a read that began before one is done again (see weights.ts). */
let changeCount = 0

async function loadPlans(userId: number): Promise<void> {
  try {
    for (;;) {
      const changesBefore = changeCount
      const stored = await transaction('plans', 'readonly', (tx) =>
        request<StoredPlan[]>(tx.objectStore('plans').getAll(dayKeyRange(userId))),
      )
      if (changeCount !== changesBefore) continue
      // Parsed: a plan stored before a field was added doesn't have it, and the defaults fill it
      // in (as the server does). The stored type says the field is there; on disk it may not be.
      const plans = stored
        .filter((plan) => plan.deletedAt === null)
        .map((plan): PlanPeriod => (plan.data ? { from: plan.from, data: planData.parse(plan.data), result: plan.result } : { from: plan.from, data: null, result: null }))
      cache.set(userId, { status: 'ready', plans })
      break
    }
  } catch (error) {
    cache.set(userId, { status: 'error' })
    console.warn('[plans] could not read the plans', error)
  }
  subscribers.forEach((fn) => fn())
}

/** The user's plans changed on disk (here or by the sync): read them again if shown. */
export function refreshPlans(userId: number): void {
  changeCount++
  if (cache.has(userId)) void loadPlans(userId)
}

function subscribe(fn: () => void) {
  subscribers.add(fn)
  return () => subscribers.delete(fn)
}

/** The signed-in user's plans, oldest first: loading until read from disk. */
export function usePlans(): Plans {
  const { id: userId } = useMe()
  const plans = useSyncExternalStore(subscribe, () => cache.get(userId) ?? LOADING)

  useEffect(() => {
    if (!cache.has(userId)) {
      cache.set(userId, LOADING)
      void loadPlans(userId)
    }
  }, [userId])

  return plans
}

/**
 * The plan in force on a day: the one that started last, on that day or before. Null before the
 * first plan, or after a stop. Plans are oldest first.
 */
export function planOn(plans: PlanPeriod[], date: string): Plan | null {
  const period = plans.findLast((plan) => plan.from <= date)
  return period?.data ? period : null
}

/**
 * When the goal in force on `date` started: plans that only changed the macros (calories within
 * 50 kcal) don't restart it. Null without a goal that day.
 */
export function goalStart(plans: PlanPeriod[], date: string): string | null {
  return goalStartOf(plans.filter((plan) => plan.from <= date))
}

/** The result of a plan if it started today. */
export const computeToday = (data: PlanData): PlanResult => computePlan(data, thisYear())

/** Stores a plan or a stop starting today, replacing whatever already starts today. */
async function writeToday(period: Omit<Plan, 'from'> | Omit<Stop, 'from'>): Promise<void> {
  const userId = currentUserId()
  const stored: StoredPlan = { ...period, from: todayLocal(), updatedAt: Date.now(), deletedAt: null, userId, synced: 0 }
  await transaction('plans', 'readwrite', (tx) => {
    tx.objectStore('plans').put(stored)
  })
  refreshPlans(userId)
  writeListeners.forEach((fn) => fn())
}

/** Saves a plan starting today, with its result computed now: past days keep the target they had. */
export function savePlan(data: PlanData): Promise<void> {
  // Checked here too: a quiz bug must not store a plan the sync would refuse forever.
  const checked = planData.parse(data)
  return writeToday({ data: checked, result: computeToday(checked) })
}

/**
 * The plan in force, with a planned break: weigh-ins before `trackFrom` don't count. Saved from
 * today with the result kept as it is: recomputing could move the goal (a birthday, new formulas),
 * and a break doesn't change the calories.
 */
export function saveTrackFrom(plan: Plan, trackFrom: string): Promise<void> {
  return writeToday({ data: planData.parse({ ...plan.data, trackFrom }), result: plan.result })
}

/**
 * No goal from today on: past days keep theirs. Stored like a plan, without data, so it syncs the
 * same way. A new plan saved later replaces the stop.
 */
export function stopPlan(): Promise<void> {
  return writeToday({ data: null, result: null })
}

/** Calls `fn` after each save made on this device, once it is on disk. */
export function onPlanWrite(fn: () => void): () => void {
  writeListeners.add(fn)
  return () => writeListeners.delete(fn)
}
