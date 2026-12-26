// A friend's plan, made with the quizzes in friend mode (`?for=friend`), so that each quiz can be
// taken or taken again for them. Kept in memory only: never on disk, never sent. It's someone
// else's health data, who agreed to nothing. Gone on reload and on sign-out.
import { useSyncExternalStore } from 'react'
import type { PlanData } from '@scale/shared'
import { onAuthChange, signedInUser } from './auth'

let current: PlanData | null = null
const subscribers = new Set<() => void>()

/** Replaces the friend's plan, or forgets it with null (another friend, or signed out). */
export function setFriendPlan(plan: PlanData | null): void {
  current = plan
  subscribers.forEach((fn) => fn())
}

function subscribe(fn: () => void) {
  subscribers.add(fn)
  return () => subscribers.delete(fn)
}

/** The friend's plan so far, or null before their calorie goal quiz. */
export function useFriendPlan(): PlanData | null {
  return useSyncExternalStore(subscribe, () => current)
}

onAuthChange(() => {
  if (!signedInUser() && current) setFriendPlan(null)
})
