// "How you're doing": the pace of the weigh-ins against the pace of the plan, then what to do about
// a difference. Pure: today and the year come in, so the answer doesn't depend on the clock.
//
// Every pace here is signed, in % of body weight a week, of the plan's `weightKg`, like
// `PlanResult.ratePct`.
import { computePlan, KCAL_PER_G, KCAL_PER_KG, MIN_FAT_G_PER_KG, MIN_KCAL, UNDERWEIGHT_BMI } from './computePlan.ts'
import type { MacroSplit } from './plan.ts'
import { MAX_MAINTENANCE_SHIFT, planData, type PlanData, type PlanResult } from './plan.ts'

/** The weigh-ins looked at: four weeks. Long enough to see through the water, short enough to follow a change. */
export const WINDOW_DAYS = 28
/** The first days of a goal (or after a break) are mostly water and glycogen: left out. */
export const WATER_DAYS = 4
/** An answer needs weigh-ins spanning this many days... */
export const MIN_SPAN_DAYS = 10
/** ...at least this many of them... */
export const MIN_WEIGH_INS = 6
/** ...and the last one less than this many days old: an old pace says little about today. */
export const STALE_DAYS = 7
/** Plans within this of the current goal's calories are the same goal: saving new macros doesn't restart the clock. */
export const SAME_GOAL_KCAL = 50

/**
 * After a goal change, when the Food Log shows the previous goal was followed: a first look after
 * this many days. The body's reaction to new calories shows within days (water and glycogen
 * first), and someone who stalled while following their goal shouldn't wait two more weeks to
 * learn whether the change broke the plateau. Not proof: the full verdict still comes later.
 */
export const FIRST_LOOK_DAYS = 3
/**
 * How far the weight has to move from where it was heading, in % of body weight, to call it a
 * reaction. About two standard errors of the difference of two short averages of noisy weigh-ins.
 */
const REACTION_PCT = 0.3

/** The fastest paces the quiz offers. Only a goal set by hand can be outside them. */
export const HEALTHY_PACE = { min: -1, max: 0.5 } as const
/** How far past the healthy range the pace has to be to say so: the line itself isn't a cliff. */
const UNHEALTHY_MARGIN = 0.25
/** Within this of the aim: on track. */
const ON_TRACK = 0.15
/** Within this: close enough, nothing to change. */
const CLOSE = 0.25
/**
 * A difference is "sure" when it is at least this many standard errors of the pace. Weight moves
 * by a kilo from day to day: without it, two noisy weeks would ask for a new goal.
 */
const SURE_SE = 2.5
/** Under this, the plan is to keep the weight. */
export const KEEP_PACE = 0.1
/** A weekly average needs this many weigh-ins. */
const WEEK_MIN_WEIGH_INS = 3

/** A day counts as logged with at least this share of the goal: a half-logged day would pull the average down. */
const LOGGED_SHARE = 0.6
/** The average eaten is known with at least this many logged days... */
const MIN_LOGGED_DAYS = 10
/** ...that are at least this share of the days covered. */
const MIN_LOGGED_COVER = 0.6
/** Eating more than this off the goal explains a gap. */
const FOLLOW_GOAL_KCAL = 100

/** A new goal moves by steps of this... */
const STEP_KCAL = 50
/** ...at most this either way at once: the next check tells whether it was enough. */
const MAX_STEP_KCAL = 250
/** A smaller change isn't worth suggesting. */
const MIN_CHANGE_KCAL = 50

const DAY_MS = 86_400_000

/** "2026-12-23" -> days since 1970. In UTC on purpose: every day is 24 h there (no DST). */
function dayOf(date: string): number {
  const [year, month, day] = date.split('-').map(Number)
  return Date.UTC(year!, month! - 1, day!) / DAY_MS
}

/** The local day `days` after `date` (before it if negative). */
export function shiftDate(date: string, days: number): string {
  return new Date((dayOf(date) + days) * DAY_MS).toISOString().slice(0, 10)
}

/** Days from `from` to `to`. */
export const daysBetween = (from: string, to: string): number => dayOf(to) - dayOf(from)

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))
const later = (a: string, b: string) => (a > b ? a : b)

/** Daily calories for a pace of 1 % a week, at 7700 kcal per kg. */
const kcalPerPct = (weightKg: number) => ((weightKg / 100) * KCAL_PER_KG) / 7

export type TrackWeight = { date: string; weightKg: number }
export type TrackPlan = { data: PlanData; result: PlanResult }

/**
 * When the goal in force started: the start of the last plan, walking back over the plans before
 * it while their calories stay within SAME_GOAL_KCAL of its own. A stop ends the walk. Null after
 * a stop. Plans oldest first, none starting after today.
 */
export function goalStartOf(periods: readonly { from: string; result: { kcal: number } | null }[]): string | null {
  const current = periods.at(-1)
  if (!current?.result) return null
  const kcal = current.result.kcal
  let start = current.from
  for (let i = periods.length - 2; i >= 0; i--) {
    const result = periods[i]!.result
    // Compared with the current goal, not the one after: small steps would otherwise add up.
    if (!result || Math.abs(result.kcal - kcal) > SAME_GOAL_KCAL) break
    start = periods[i]!.from
  }
  return start
}

/** The goal before the current one: its calories, and the days it covered. */
export type PreviousGoal = { start: string; until: string; kcal: number }

/** The goal in force before the one that started on `goalStart`. Null when there was none, or a stop. */
export function previousGoalOf(periods: readonly { from: string; result: { kcal: number } | null }[], goalStart: string): PreviousGoal | null {
  const before = periods.filter(({ from }) => from < goalStart)
  const last = before.at(-1)
  const start = goalStartOf(before)
  if (!last?.result || start === null) return null
  return { start, until: goalStart, kcal: last.result.kcal }
}

/** The days the Food Log is read to tell whether the previous goal was followed: its last 4 weeks at most. */
export const followedFrom = (previous: PreviousGoal): string => later(shiftDate(previous.until, -WINDOW_DAYS), previous.start)

/** Whether the Food Log shows the previous goal was followed: known, and within FOLLOW_GOAL_KCAL of it. */
export function followedGoal(dailyKcal: ReadonlyMap<string, number> | null, previous: PreviousGoal): boolean {
  const eaten = averageEaten(dailyKcal, followedFrom(previous), previous.until, previous.kcal)
  return eaten !== null && Math.abs(eaten.kcal - previous.kcal) <= FOLLOW_GOAL_KCAL
}

/** The average of the last 7 days and of the 7 before: each weekday against itself a week earlier. */
export type WeeklyAverages = { thisWeek: number | null; lastWeek: number | null }

function averageOf(weights: readonly TrackWeight[], from: string, to: string): number | null {
  const week = weights.filter(({ date }) => date >= from && date <= to)
  if (week.length < WEEK_MIN_WEIGH_INS) return null
  return week.reduce((sum, { weightKg }) => sum + weightKg, 0) / week.length
}

/** For display only: a week is mostly water, so these never decide the verdict. */
export function weeklyAverages(weights: readonly TrackWeight[], today: string): WeeklyAverages {
  return {
    thisWeek: averageOf(weights, shiftDate(today, -6), today),
    lastWeek: averageOf(weights, shiftDate(today, -13), shiftDate(today, -7)),
  }
}

/** Why there's no answer yet. */
export type Waiting =
  | { reason: 'early'; days: number }
  | { reason: 'few'; missing: number }
  | { reason: 'stale' }
  /** A new goal after a followed one: the first look comes in `days`. */
  | { reason: 'firstLook'; days: number }

export type Verdict = 'tooLight' | 'unhealthy' | 'onTrack' | 'close' | 'unsure' | 'drift' | 'faster' | 'slow'

type CheckBase = {
  weekly: WeeklyAverages
  /** The plan's pace, within the healthy range. */
  aim: number
  /** The plan's own pace is outside the healthy range: only a goal set by hand can be. */
  aimOutOfRange: boolean
}

/** What the weigh-ins since `from` say, up to today. */
type Window = { from: string; weighIns: TrackWeight[] }

export type TrackCheck =
  /** A planned break: no verdict until `until`. */
  | (CheckBase & { status: 'break'; until: string })
  | (CheckBase & Window & { status: 'waiting'; waiting: Waiting })
  /**
   * A new goal after a followed one, before the full verdict: whether the weight has started to
   * move away from where it was heading, the way the change asks. `fullIn`: days until the verdict.
   */
  | (CheckBase & Window & { status: 'firstLook'; reacting: boolean; fullIn: number })
  | (CheckBase &
      Window & {
        status: 'verdict'
        verdict: Verdict
        /** The pace of the weigh-ins, and its standard error. */
        pace: number
        se: number
        /** pace − aim: positive when the weight goes up faster (or down slower) than planned. */
        gap: number
      })

function waitingFor({ from, weighIns }: Window, today: string): Waiting | null {
  const first = weighIns[0]
  const last = weighIns.at(-1)
  if (last && daysBetween(last.date, today) >= STALE_DAYS) return { reason: 'stale' }
  // None yet: stale once the window is old enough to have had some.
  if (!first || !last) return daysBetween(from, today) >= STALE_DAYS ? { reason: 'stale' } : { reason: 'early', days: Math.max(1, MIN_SPAN_DAYS - daysBetween(from, today)) }
  if (daysBetween(first.date, last.date) < MIN_SPAN_DAYS) {
    return { reason: 'early', days: Math.max(1, MIN_SPAN_DAYS - daysBetween(first.date, today)) }
  }
  if (weighIns.length < MIN_WEIGH_INS) return { reason: 'few', missing: MIN_WEIGH_INS - weighIns.length }
  return null
}

/** The least-squares line through the weigh-ins: its slope as a pace, its standard error, and its weight today. */
function fitLine(weighIns: readonly TrackWeight[], weightKg: number, today: string) {
  const n = weighIns.length
  const xs = weighIns.map(({ date }) => dayOf(date))
  const meanX = xs.reduce((sum, x) => sum + x, 0) / n
  const meanY = weighIns.reduce((sum, { weightKg }) => sum + weightKg, 0) / n
  let sxx = 0
  let sxy = 0
  weighIns.forEach(({ weightKg: y }, i) => {
    sxx += (xs[i]! - meanX) ** 2
    sxy += (xs[i]! - meanX) * (y - meanY)
  })
  const slope = sxy / sxx
  const residuals = weighIns.reduce((sum, { weightKg: y }, i) => sum + (y - meanY - slope * (xs[i]! - meanX)) ** 2, 0)
  const slopeSe = Math.sqrt(residuals / (n - 2) / sxx)
  const toPct = (kgPerDay: number) => ((kgPerDay * 7) / weightKg) * 100
  return { pace: toPct(slope), se: toPct(slopeSe), kgToday: meanY + slope * (dayOf(today) - meanX), slopeKgPerDay: slope }
}

function verdictOf(pace: number, se: number, aim: number, cut: boolean, bmi: number): Verdict {
  const sure = (difference: number) => Math.abs(difference) >= SURE_SE * se
  if (cut && bmi < UNDERWEIGHT_BMI) return 'tooLight'
  const pastLoss = HEALTHY_PACE.min - pace
  if (pastLoss >= UNHEALTHY_MARGIN && sure(pastLoss)) return 'unhealthy'
  // A cut gaining fast is off plan, not a health risk worth alarming over: `slow` says it.
  const pastGain = pace - HEALTHY_PACE.max
  if (!cut && pastGain >= UNHEALTHY_MARGIN && sure(pastGain)) return 'unhealthy'
  const gap = pace - aim
  if (Math.abs(gap) <= ON_TRACK) return 'onTrack'
  if (Math.abs(gap) < CLOSE) return 'close'
  // Not merged with `close`: someone whose weight stalled must not be told not to worry.
  if (!sure(gap)) return 'unsure'
  if (Math.abs(aim) < KEEP_PACE) return 'drift'
  if (Math.sign(gap) === Math.sign(aim)) return 'faster'
  return 'slow'
}

type CheckInput = {
  plan: TrackPlan
  /** From goalStartOf. */
  goalStart: string
  /** The goal before this one, when the Food Log shows it was followed (followedGoal): a quicker answer. */
  followedPrevious?: { kcal: number } | null
  /** Oldest first. */
  weights: readonly TrackWeight[]
  today: string
}

/** Whether the weight follows the plan. */
export function checkTrack({ plan, goalStart, followedPrevious = null, weights, today }: CheckInput): TrackCheck {
  const { data, result } = plan
  const aim = clamp(result.ratePct, HEALTHY_PACE.min, HEALTHY_PACE.max)
  const base: CheckBase = { weekly: weeklyAverages(weights, today), aim, aimOutOfRange: aim !== result.ratePct }
  if (data.trackFrom !== null && data.trackFrom > today) return { ...base, status: 'break', until: data.trackFrom }

  // A break that ended later than the goal started wins, and its first days are water too.
  const start = data.trackFrom === null ? goalStart : later(goalStart, data.trackFrom)
  // A change from a goal that was followed: the habits stay, only the amounts move, so no water
  // days to wait out. Not after a break, which is a change of habits.
  const quick = followedPrevious !== null && start === goalStart
  const from = later(shiftDate(today, -(WINDOW_DAYS - 1)), quick ? start : shiftDate(start, WATER_DAYS))
  const window: Window = { from, weighIns: weights.filter(({ date }) => date >= from && date <= today) }
  const waiting = waitingFor(window, today)
  if (waiting && quick && waiting.reason !== 'stale') {
    return firstLook({ base, window, weights, goalStart, today, weightKg: data.weightKg, direction: Math.sign(result.kcal - followedPrevious.kcal) })
  }
  if (waiting) return { ...base, ...window, status: 'waiting', waiting }

  const { pace, se, kgToday } = fitLine(window.weighIns, data.weightKg, today)
  const kg = base.weekly.thisWeek ?? kgToday
  const bmi = kg / (data.heightCm / 100) ** 2
  const verdict = verdictOf(pace, se, aim, result.ratePct < 0, bmi)
  return { ...base, ...window, status: 'verdict', verdict, pace, se, gap: pace - aim }
}

type FirstLookInput = {
  base: CheckBase
  window: Window
  weights: readonly TrackWeight[]
  goalStart: string
  today: string
  weightKg: number
  /** +1: the new goal has more calories than the previous one; −1: fewer. */
  direction: number
}

/**
 * The first days of a new goal after a followed one. Compares the weigh-ins since the change with
 * where the weight was heading before it (the line through the two weeks before, or their average
 * when too few for a line): a reaction is a move of at least REACTION_PCT the way the calories went.
 */
function firstLook({ base, window, weights, goalStart, today, weightKg, direction }: FirstLookInput): TrackCheck {
  const sinceChange = daysBetween(goalStart, today)
  if (sinceChange < FIRST_LOOK_DAYS) return { ...base, ...window, status: 'waiting', waiting: { reason: 'firstLook', days: FIRST_LOOK_DAYS - sinceChange } }
  // The day of the change itself is mostly before it: weighed in the morning.
  const after = weights.filter(({ date }) => date > goalStart && date <= today)
  const before = weights.filter(({ date }) => date >= shiftDate(goalStart, -13) && date <= goalStart)
  const fullIn = Math.max(1, MIN_SPAN_DAYS - sinceChange)
  if (after.length === 0 || before.length < WEEK_MIN_WEIGH_INS) {
    // Nothing to compare: say how many weigh-ins are missing, as the usual wait does.
    return { ...base, ...window, status: 'waiting', waiting: { reason: 'few', missing: Math.max(1, MIN_WEIGH_INS - window.weighIns.length) } }
  }
  const lined = before.length >= MIN_WEIGH_INS && daysBetween(before[0]!.date, before.at(-1)!.date) >= 7
  const line = lined ? fitLine(before, weightKg, goalStart) : null
  const expected = (date: string) => (line ? line.kgToday + line.slopeKgPerDay * daysBetween(goalStart, date) : mean(before))
  const moved = after.reduce((sum, { date, weightKg: kg }) => sum + kg - expected(date), 0) / after.length
  const reacting = direction * moved >= (REACTION_PCT / 100) * weightKg
  return { ...base, ...window, status: 'firstLook', reacting, fullIn }
}

const mean = (weights: readonly TrackWeight[]) => weights.reduce((sum, { weightKg }) => sum + weightKg, 0) / weights.length

/** "It was planned" makes sense here: a holiday explains it. Not when losing too fast. */
export function canBePlanned(check: TrackCheck): boolean {
  if (check.status !== 'verdict') return false
  const { verdict, pace } = check
  return verdict === 'slow' || verdict === 'faster' || verdict === 'drift' || (verdict === 'unhealthy' && pace > 0)
}

/** The average of the logged days, and how many there were. */
export type Eaten = { kcal: number; days: number }

/**
 * The average eaten over the days the verdict covers, today left out (not over yet). Only days
 * with at least LOGGED_SHARE of the goal count. Null when too few are logged, or the Food Log
 * couldn't be read (`dailyKcal` null).
 */
export function averageEaten(dailyKcal: ReadonlyMap<string, number> | null, from: string, today: string, goalKcal: number): Eaten | null {
  if (!dailyKcal) return null
  const covered = daysBetween(from, today)
  const logged: number[] = []
  for (let i = 0; i < covered; i++) {
    const kcal = dailyKcal.get(shiftDate(from, i)) ?? 0
    if (kcal >= LOGGED_SHARE * goalKcal) logged.push(kcal)
  }
  if (logged.length < MIN_LOGGED_DAYS || logged.length < MIN_LOGGED_COVER * covered) return null
  return { kcal: logged.reduce((sum, kcal) => sum + kcal, 0) / logged.length, days: logged.length }
}

/** Rounded to STEP_KCAL, at most MAX_STEP_KCAL either way. `|| 0`: never -0. */
const stepOf = (kcal: number) => Math.round(clamp(kcal, -MAX_STEP_KCAL, MAX_STEP_KCAL) / STEP_KCAL) * STEP_KCAL || 0

/**
 * Macros in grams, moved by `kcal`. More goes to carbs. Less comes from carbs first, then fat down
 * to MIN_FAT_G_PER_KG, never from protein: it keeps the muscle a lower goal is about. What they
 * can't give is left out: the change is smaller.
 */
export function moveMacros({ protein, fat, carbs }: MacroSplit, kcal: number, weightKg: number): MacroSplit {
  if (kcal >= 0) return { protein, fat, carbs: carbs + Math.round(kcal / KCAL_PER_G.carbs) }
  const fromCarbs = Math.min(carbs, Math.round(-kcal / KCAL_PER_G.carbs))
  const left = -kcal - fromCarbs * KCAL_PER_G.carbs
  const fatMin = Math.min(fat, Math.ceil(MIN_FAT_G_PER_KG * weightKg))
  const fromFat = Math.min(fat - fatMin, Math.max(0, Math.round(left / KCAL_PER_G.fat)))
  return { protein, fat: fat - fromFat, carbs: carbs - fromCarbs }
}

/**
 * The goal the weigh-ins call for. It corrects the maintenance, not the calories alone: lowering
 * only the calories makes the plan look faster, so the next check would ask for less again,
 * forever. The calories move by what closes the gap to the aim; the maintenance by what the
 * weigh-ins show it was wrong by (the plan's pace − the real one). The two are the same unless the
 * goal itself was outside the healthy range.
 *
 * A goal set by hand moves too: its calories, or its macros in grams (moveMacros). Never lowered
 * under the BMR nor MIN_KCAL. Null when the limits leave less than MIN_CHANGE_KCAL, or the
 * maintenance would move past MAX_MAINTENANCE_SHIFT: the estimate can't be that wrong, something
 * else is (food not logged, a quiz answer).
 */
export function suggestGoal(plan: TrackPlan, pace: number, aim: number, year: number): TrackPlan | null {
  const { data, result } = plan
  const k = kcalPerPct(data.weightKg)
  const step = stepOf((aim - pace) * k)
  const shift = data.maintenanceShift + stepOf((result.ratePct - pace) * k)
  if (Math.abs(shift) > MAX_MAINTENANCE_SHIFT) return null

  const floor = Math.max(result.bmr, MIN_KCAL[data.sex])
  // A lower goal stops at the floor; one already under it (set by hand) isn't lowered further.
  const target = step < 0 ? Math.max(result.kcal + step, Math.min(floor, result.kcal)) : result.kcal + step
  let manual = data.manual
  if (manual?.by === 'kcal') manual = { by: 'kcal', kcal: target }
  else if (manual?.by === 'macros') manual = { by: 'macros', ...moveMacros(manual, target - result.kcal, data.weightKg) }
  const parsed = planData.safeParse({ ...data, maintenanceShift: shift, manual })
  if (!parsed.success) return null

  // A computed goal follows the corrected maintenance through the usual maths (cap, floor).
  const next = computePlan(parsed.data, year)
  if (next.kcal < result.kcal && next.kcal < Math.max(floor, next.bmr)) return null
  if (Math.abs(next.kcal - result.kcal) < MIN_CHANGE_KCAL) return null
  return { data: parsed.data, result: next }
}

export type Advice =
  /** Losing or gaining too fast, and the goal itself asks for it. */
  | 'goalTooFast'
  /** The goal is fine: eating more (or less) than it explains the gap. Aim for it first. */
  | 'followGoal'
  /** Eating the goal, and still off: the body burns more or less than estimated. */
  | 'newGoal'
  /** Not enough logged to tell which: aim for the goal first, or change it if already there. */
  | 'unknown'
  /** A new goal was called for, but none fits the limits: check the log, then redo the quiz. */
  | 'checkLog'

export type TrackAdvice = { advice: Advice; suggestion: TrackPlan | null }

const ADVISED: ReadonlySet<Verdict> = new Set(['slow', 'faster', 'drift', 'unhealthy'])

/** What to do about the verdict, if anything: null when nothing needs doing. */
export function adviseTrack(plan: TrackPlan, check: TrackCheck, eaten: Eaten | null, year: number): TrackAdvice | null {
  if (check.status !== 'verdict' || !ADVISED.has(check.verdict)) return null
  const { verdict, pace, gap, aim } = check
  const { kcal, ratePct } = plan.result
  const withSuggestion = (advice: Advice): TrackAdvice => {
    const suggestion = suggestGoal(plan, pace, aim, year)
    return suggestion ? { advice, suggestion } : { advice: 'checkLog', suggestion: null }
  }

  const losing = pace < 0
  if (verdict === 'unhealthy' && (losing ? ratePct < HEALTHY_PACE.min : ratePct > HEALTHY_PACE.max)) return withSuggestion('goalTooFast')
  // Eating over the goal explains a weight going up faster than planned (gap > 0), under it the other way.
  if (eaten && (gap > 0 ? eaten.kcal > kcal + FOLLOW_GOAL_KCAL : eaten.kcal < kcal - FOLLOW_GOAL_KCAL)) return { advice: 'followGoal', suggestion: null }
  return withSuggestion(eaten ? 'newGoal' : 'unknown')
}
