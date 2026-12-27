import type { PlanData } from '@scale/shared'

/** Same JSON value, whatever the order of the keys: the quizzes build their objects by hand. */
function sameValue(a: unknown, b: unknown): boolean {
  if (a === b) return true
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false
  if (Array.isArray(a) !== Array.isArray(b)) return false
  const keysA = Object.keys(a)
  const keysB = Object.keys(b)
  return (
    keysA.length === keysB.length &&
    keysA.every((key) => sameValue((a as Record<string, unknown>)[key], (b as Record<string, unknown>)[key]))
  )
}

/**
 * The maintenance correction a quiz keeps. It says what the formulas got wrong for these answers
 * (activity, refine): kept while they stay the same, even when the pace changes (a cut becoming a
 * bulk), and back to 0 once they change, because the formulas then estimate something else.
 */
export function keptShift(before: PlanData | null, after: Pick<PlanData, 'activity' | 'refine'>): number {
  if (!before) return 0
  return sameValue(before.activity, after.activity) && sameValue(before.refine, after.refine) ? before.maintenanceShift : 0
}
