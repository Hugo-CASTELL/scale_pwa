import { describe, expect, it } from 'vitest'
import { adviseTrack, averageEaten, canBePlanned, checkTrack, followedGoal, goalStartOf, moveMacros, previousGoalOf, shiftDate, suggestGoal, type TrackCheck, type TrackPlan, type TrackWeight } from './checkTrack.ts'
import { computePlan, MIN_KCAL } from './computePlan.ts'
import type { PlanData } from './plan.ts'

const TODAY = '2026-12-27'
const YEAR = 2026
/** Water and salt: the same week of ups and downs, again and again. Averages 0. */
const NOISE = [0.3, -0.4, 0.1, 0.5, -0.2, -0.5, 0.2]

/** A man, 25, 180 cm, 80 kg, on a cut (−0.5 % a week). */
const M: PlanData = {
  unit: 'metric',
  sex: 'male',
  birthYear: YEAR - 25,
  heightCm: 180,
  weightKg: 80,
  pace: 'cut',
  activity: { by: 'steps', steps: 7000 },
  refine: null,
  macros: null,
  manual: null,
  maintenanceShift: 0,
  trackFrom: null,
}

const planOf = (data: PlanData): TrackPlan => ({ data, result: computePlan(data, YEAR) })
const daysAgo = (days: number, today = TODAY) => shiftDate(today, -days)

/** One weigh-in a day for `days` days, the last one on `today`, moving `kgPerWeek` from `startKg`, plus the noise. */
function weighIns(kgPerWeek: number, { days = 40, startKg = 80, today = TODAY } = {}): TrackWeight[] {
  return Array.from({ length: days }, (_, d) => ({
    date: daysAgo(days - 1 - d, today),
    weightKg: startKg + (kgPerWeek / 7) * d + NOISE[d % 7]!,
  }))
}

function check(plan: TrackPlan, weights: TrackWeight[], { goalDaysAgo = 40, today = TODAY } = {}): TrackCheck {
  return checkTrack({ plan, goalStart: daysAgo(goalDaysAgo, today), weights, today })
}

const answer = (c: TrackCheck) => (c.status === 'verdict' ? c.verdict : c.status)

describe('checkTrack, the verdict', () => {
  const cases: [PlanData['pace'], number, string][] = [
    ['cut', -0.4, 'onTrack'],
    ['cut', -0.24, 'close'],
    ['cut', -0.56, 'close'],
    ['cut', 0, 'slow'],
    ['cut', 0.3, 'slow'],
    // Gaining fast on a cut: off plan, not alarming.
    ['cut', 0.8, 'slow'],
    ['cut', -0.8, 'faster'],
    ['cut', -1.1, 'unhealthy'],
    // −0.55 %: faster than planned, still within the healthy range.
    ['leanCut', -0.44, 'faster'],
    ['leanBulk', 0.2, 'onTrack'],
    ['leanBulk', -0.2, 'slow'],
    ['leanBulk', 0.5, 'faster'],
    ['leanBulk', 0.8, 'unhealthy'],
    ['maintain', 0, 'onTrack'],
    ['maintain', 0.4, 'drift'],
    ['maintain', -0.4, 'drift'],
  ]
  it.each(cases)('plan %s, %f kg a week: %s', (pace, kgPerWeek, expected) => {
    expect(answer(check(planOf({ ...M, pace }), weighIns(kgPerWeek)))).toBe(expected)
  })

  it('is unsure of a stall on a goal started 15 days ago: too few days to tell it from the noise', () => {
    expect(answer(check(planOf(M), weighIns(0), { goalDaysAgo: 15 }))).toBe('unsure')
  })

  it('gives the pace in % a week and looks at the last 28 days', () => {
    const c = check(planOf(M), weighIns(-0.4))
    expect(c.status).toBe('verdict')
    if (c.status !== 'verdict') return
    expect(c.pace).toBeCloseTo(-0.5, 1)
    expect(c.from).toBe(daysAgo(27))
    expect(c.weighIns).toHaveLength(28)
  })

  it('stops a cut under a BMI of 18.5', () => {
    // 59 kg at 180 cm: BMI 18.2.
    const plan = planOf({ ...M, weightKg: 62 })
    expect(answer(check(plan, weighIns(-0.1, { startKg: 59.2 })))).toBe('tooLight')
  })

  it('says nothing of the BMI when not cutting', () => {
    const plan = planOf({ ...M, weightKg: 62, pace: 'maintain' })
    expect(answer(check(plan, weighIns(0, { startKg: 59 })))).toBe('onTrack')
  })

  it('flags a goal set by hand outside the healthy range, and aims within it', () => {
    // 1400 kcal on a maintenance of 2481: −1.23 % a week.
    const c = check(planOf({ ...M, manual: { by: 'kcal', kcal: 1400 } }), weighIns(-0.8))
    expect(c).toMatchObject({ aim: -1, aimOutOfRange: true })
    expect(answer(c)).toBe('onTrack')
  })
})

describe('checkTrack, waiting', () => {
  it('early: the goal started 8 days ago, its first 4 days left out', () => {
    expect(check(planOf(M), weighIns(-0.4), { goalDaysAgo: 8 })).toMatchObject({ status: 'waiting', waiting: { reason: 'early', days: 6 } })
  })

  it('early, before any weigh-in', () => {
    expect(check(planOf(M), [], { goalDaysAgo: 5 })).toMatchObject({ status: 'waiting', waiting: { reason: 'early', days: 9 } })
  })

  it('few: weigh-ins every 6 days', () => {
    const sparse = weighIns(-0.4).filter((_, i, all) => (all.length - 1 - i) % 6 === 0)
    expect(check(planOf(M), sparse)).toMatchObject({ status: 'waiting', waiting: { reason: 'few', missing: 1 } })
  })

  it('stale: no weigh-in for 7 days', () => {
    const stopped = weighIns(-0.4).filter(({ date }) => date <= daysAgo(7))
    expect(check(planOf(M), stopped)).toMatchObject({ status: 'waiting', waiting: { reason: 'stale' } })
  })
})

describe('checkTrack, a planned break', () => {
  it('waits while it goes on', () => {
    const until = shiftDate(TODAY, 5)
    expect(check(planOf({ ...M, trackFrom: until }), weighIns(0.5))).toMatchObject({ status: 'break', until })
  })

  it('leaves out the weigh-ins before it, and the 4 days after', () => {
    // A holiday until 20 days ago: up 2 kg, then back on a −0.4 kg a week pace.
    const weights = weighIns(-0.4).map((w) => (w.date < daysAgo(20) ? { ...w, weightKg: w.weightKg - 2 } : w))
    const plan = planOf({ ...M, trackFrom: daysAgo(20) })
    const c = check(plan, weights)
    expect(c).toMatchObject({ status: 'verdict', verdict: 'onTrack', from: daysAgo(16) })
    expect(answer(check(planOf(M), weights))).not.toBe('onTrack')
  })

  it('counts from the goal when the break is older than it', () => {
    expect(check(planOf({ ...M, trackFrom: daysAgo(60) }), weighIns(-0.4))).toMatchObject({ verdict: 'onTrack', from: daysAgo(27) })
  })
})

describe('goalStartOf', () => {
  const plan = (from: string, kcal: number) => ({ from, result: { kcal } })
  const stop = (from: string) => ({ from, result: null })

  it('walks back while the calories stay within 50 kcal of the current goal', () => {
    // New macros (same calories), then a small change, then the goal before: 200 kcal more.
    expect(goalStartOf([plan('2026-10-01', 2200), plan('2026-11-01', 2000), plan('2026-11-10', 2000), plan('2026-12-01', 2040)])).toBe('2026-11-01')
  })

  it('compares with the current goal, so small steps add up', () => {
    expect(goalStartOf([plan('2026-10-01', 1920), plan('2026-11-01', 1960), plan('2026-12-01', 2000)])).toBe('2026-11-01')
  })

  it('stops at a stop, and is null after one', () => {
    expect(goalStartOf([plan('2026-10-01', 2000), stop('2026-11-01'), plan('2026-12-01', 2000)])).toBe('2026-12-01')
    expect(goalStartOf([plan('2026-10-01', 2000), stop('2026-11-01')])).toBeNull()
    expect(goalStartOf([])).toBeNull()
  })
})

describe('canBePlanned', () => {
  it('on slow, faster and drift, and on gaining too fast; not on losing too fast', () => {
    expect(canBePlanned(check(planOf(M), weighIns(0)))).toBe(true)
    expect(canBePlanned(check(planOf({ ...M, pace: 'leanBulk' }), weighIns(0.8)))).toBe(true)
    expect(canBePlanned(check(planOf(M), weighIns(-1.1)))).toBe(false)
    expect(canBePlanned(check(planOf(M), weighIns(-0.4)))).toBe(false)
  })
})

/** The same calories every day of the last `days` days, today left out. */
function eatenEvery(kcal: number, days = 40, today = TODAY): Map<string, number> {
  return new Map(Array.from({ length: days }, (_, i) => [daysAgo(i + 1, today), kcal]))
}

describe('averageEaten', () => {
  const from = daysAgo(27)

  it('averages the logged days, today left out', () => {
    const daily = eatenEvery(2000)
    daily.set(TODAY, 300)
    expect(averageEaten(daily, from, TODAY, 2000)).toEqual({ kcal: 2000, days: 27 })
  })

  it('leaves out days under 60 % of the goal: half-logged', () => {
    const daily = eatenEvery(2100)
    for (let i = 1; i <= 5; i++) daily.set(daysAgo(i), 800)
    expect(averageEaten(daily, from, TODAY, 2000)).toEqual({ kcal: 2100, days: 22 })
  })

  it('is unknown under 10 logged days, or under 60 % of the days covered', () => {
    expect(averageEaten(eatenEvery(2000, 9), daysAgo(12), TODAY, 2000)).toBeNull()
    expect(averageEaten(eatenEvery(2000, 15), from, TODAY, 2000)).toBeNull()
    expect(averageEaten(eatenEvery(2000, 17), from, TODAY, 2000)).toEqual({ kcal: 2000, days: 17 })
  })

  it('is unknown when the Food Log could not be read', () => {
    expect(averageEaten(null, from, TODAY, 2000)).toBeNull()
  })
})

function advise(plan: TrackPlan, weights: TrackWeight[], daily: Map<string, number> | null, today = TODAY, goalDaysAgo = 40) {
  const c = check(plan, weights, { goalDaysAgo, today })
  if (c.status !== 'verdict') throw new Error(`No verdict: ${c.status}`)
  return { check: c, ...adviseTrack(plan, c, averageEaten(daily, c.from, today, plan.result.kcal), YEAR) }
}

describe('adviseTrack', () => {
  const plan = planOf(M)
  const goal = plan.result.kcal

  it('gives nothing to do when on track, close or unsure', () => {
    const c = check(plan, weighIns(-0.4))
    expect(adviseTrack(plan, c, null, YEAR)).toBeNull()
  })

  it('followGoal: eating more than 100 kcal over the goal explains a stall', () => {
    expect(advise(plan, weighIns(0), eatenEvery(goal + 300))).toMatchObject({ advice: 'followGoal', suggestion: null })
  })

  it('followGoal only in the direction of the gap: eating under the goal doesn\'t explain a stall', () => {
    expect(advise(plan, weighIns(0), eatenEvery(goal - 300)).advice).toBe('newGoal')
  })

  it('newGoal: eating the goal and still stalled, 250 kcal lower at most', () => {
    const { advice, suggestion } = advise(plan, weighIns(0), eatenEvery(goal))
    expect(advice).toBe('newGoal')
    expect(suggestion?.data.maintenanceShift).toBe(-250)
    // 2041 − 250 would be under his BMR: the cut stops there.
    expect(suggestion?.result.kcal).toBe(Math.max(goal - 250, plan.result.bmr))
    expect(suggestion?.result.kcal).toBe(1805)
  })

  it('unknown: too little logged, a goal suggested all the same', () => {
    expect(advise(plan, weighIns(0), new Map())).toMatchObject({ advice: 'unknown', suggestion: { result: { kcal: 1805 } } })
    expect(advise(plan, weighIns(0), null).advice).toBe('unknown')
  })

  it('newGoal for losing too fast within a healthy goal: a higher goal', () => {
    const { check: c, advice, suggestion } = advise(plan, weighIns(-1.1), eatenEvery(goal))
    expect(c.verdict).toBe('unhealthy')
    expect(advice).toBe('newGoal')
    expect(suggestion!.result.kcal).toBeGreaterThan(goal)
  })

  it('goalTooFast: the goal set by hand asks for it; the maintenance moves only by what it got wrong', () => {
    // 1300 kcal: −1.34 % a week planned. The weight follows it exactly: the maintenance was right.
    const tooFast = planOf({ ...M, manual: { by: 'kcal', kcal: 1300 } })
    const kgPerWeek = (tooFast.result.ratePct / 100) * 80
    const { advice, suggestion } = advise(tooFast, weighIns(kgPerWeek), eatenEvery(1300))
    expect(advice).toBe('goalTooFast')
    expect(suggestion?.data.maintenanceShift).toBe(0)
    expect(suggestion?.data.manual).toEqual({ by: 'kcal', kcal: 1550 })
  })

  it('moves the carbs of macros set by hand', () => {
    const byMacros = planOf({ ...M, manual: { by: 'macros', protein: 160, fat: 70, carbs: 250 } })
    const { suggestion } = advise(byMacros, weighIns(0.3), eatenEvery(byMacros.result.kcal))
    expect(suggestion?.data.manual).toEqual({ by: 'macros', protein: 160, fat: 70, carbs: 187 })
  })

  it('checkLog: the maintenance would move past 500 kcal', () => {
    const shifted = planOf({ ...M, maintenanceShift: -400 })
    expect(advise(shifted, weighIns(0), eatenEvery(shifted.result.kcal))).toMatchObject({ advice: 'checkLog', suggestion: null })
  })

  it('checkLog: a goal set by hand already at the floor can\'t go lower', () => {
    const atFloor = planOf({ ...M, manual: { by: 'kcal', kcal: 1805 } })
    expect(advise(atFloor, weighIns(0), eatenEvery(1805))).toMatchObject({ advice: 'checkLog', suggestion: null })
  })
})

describe('suggestGoal', () => {
  it('never goes under the BMR nor MIN_KCAL', () => {
    const people: PlanData[] = [
      M,
      { ...M, sex: 'female', birthYear: YEAR - 35, heightCm: 160, weightKg: 55 },
      { ...M, sex: 'female', birthYear: YEAR - 70, heightCm: 150, weightKg: 48, activity: { by: 'level', level: 'sedentary' } },
    ]
    for (const person of people) {
      for (const pace of ['aggressiveCut', 'cut', 'maintain', 'bulk'] as const) {
        for (const manual of [null, { by: 'kcal' as const, kcal: 1500 }]) {
          for (const realPace of [0.5, 1, 2]) {
            const plan = planOf({ ...person, pace, manual })
            const suggestion = suggestGoal(plan, plan.result.ratePct + realPace, plan.result.ratePct, YEAR)
            if (suggestion && suggestion.result.kcal < plan.result.kcal) {
              expect(suggestion.result.kcal).toBeGreaterThanOrEqual(Math.max(suggestion.result.bmr, MIN_KCAL[person.sex]))
            }
          }
        }
      }
    }
  })

  it('stops a lower goal set by hand at the floor', () => {
    const plan = planOf({ ...M, manual: { by: 'kcal', kcal: 1900 } })
    expect(suggestGoal(plan, plan.result.ratePct + 1, plan.result.ratePct, YEAR)?.data.manual).toEqual({ by: 'kcal', kcal: 1805 })
  })
})

describe('the new goal settles', () => {
  // A man, 25, 170 cm, 60 kg: at 80 kg, 200 kcal is only +0.23 % a week, `close`.
  const light: PlanData = { ...M, heightCm: 170, weightKg: 60 }
  const BURNS_LESS = 200

  /** The real pace, in kg a week, of eating `kcal` a day for someone burning `maintenance`. */
  const kgPerWeekOf = (kcal: number, maintenance: number) => ((kcal - maintenance) * 7) / 7700

  it('slow, takes the suggestion, then on track', () => {
    const plan = planOf(light)
    const realMaintenance = plan.result.maintenance - BURNS_LESS
    const firstPace = kgPerWeekOf(plan.result.kcal, realMaintenance)
    const switchDay = daysAgo(40)
    const before = weighIns(firstPace, { startKg: 60, today: switchDay })
    const first = advise(plan, before, eatenEvery(plan.result.kcal, 40, switchDay), switchDay)
    expect(first.check.verdict).toBe('slow')
    expect(first.advice).toBe('newGoal')
    expect(first.suggestion?.data.maintenanceShift).toBe(-BURNS_LESS)

    // 40 days on the new goal, from where the weight was (the noise aside).
    const next = first.suggestion!
    const lastKg = 60 + (firstPace / 7) * 39
    const secondPace = kgPerWeekOf(next.result.kcal, realMaintenance)
    const after = weighIns(secondPace, { startKg: lastKg, today: TODAY })
    const c = checkTrack({ plan: next, goalStart: switchDay, weights: [...before, ...after], today: TODAY })
    expect(answer(c)).toBe('onTrack')
  })
})

describe('moveMacros, for a lower goal set in grams', () => {
  it('takes from carbs first, protein untouched', () => {
    expect(moveMacros({ protein: 160, fat: 70, carbs: 250 }, -250, 80)).toEqual({ protein: 160, fat: 70, carbs: 187 })
  })

  it('then from fat, once carbs are gone', () => {
    // 30 g of carbs give 120 kcal; the other 130 come from fat (14 g).
    expect(moveMacros({ protein: 180, fat: 80, carbs: 30 }, -250, 80)).toEqual({ protein: 180, fat: 66, carbs: 0 })
  })

  it('never takes fat under 0.5 g per kg, nor protein: the change is smaller', () => {
    expect(moveMacros({ protein: 200, fat: 42, carbs: 0 }, -250, 80)).toEqual({ protein: 200, fat: 40, carbs: 0 })
  })

  it('gives more to carbs', () => {
    expect(moveMacros({ protein: 160, fat: 70, carbs: 250 }, 200, 80)).toEqual({ protein: 160, fat: 70, carbs: 300 })
  })

  it('keeps protein in a suggested goal from rules: carbs then fat take the cut', () => {
    const plan = planOf({ ...M, macros: { proteinPerKg: 2, fat: { by: 'perKg', value: 1 } }, pace: 'leanCut' })
    const suggestion = suggestGoal(plan, 0, plan.result.ratePct, YEAR)!
    expect(suggestion.result.kcal).toBeLessThan(plan.result.kcal)
    expect(suggestion.result.macros!.protein).toBe(plan.result.macros!.protein)
  })
})

describe('previousGoalOf and followedGoal', () => {
  const periods = [
    { from: '2026-10-01', result: { kcal: 2400 } },
    { from: '2026-11-01', result: { kcal: 2420 } },
    { from: '2026-12-20', result: { kcal: 2150 } },
  ]

  it('finds the goal before the current one, and where it started', () => {
    expect(previousGoalOf(periods, '2026-12-20')).toEqual({ start: '2026-10-01', until: '2026-12-20', kcal: 2420 })
  })

  it('is null after a stop, or without a goal before', () => {
    expect(previousGoalOf([{ from: '2026-11-01', result: null }, ...periods.slice(2)], '2026-12-20')).toBeNull()
    expect(previousGoalOf(periods.slice(2), '2026-12-20')).toBeNull()
  })

  it('was followed when its last weeks were logged within 100 kcal of it', () => {
    const previous = previousGoalOf(periods, '2026-12-20')!
    expect(followedGoal(eatenEvery(2480, 30, '2026-12-20'), previous)).toBe(true)
    expect(followedGoal(eatenEvery(2600, 30, '2026-12-20'), previous)).toBe(false)
    expect(followedGoal(eatenEvery(2420, 5, '2026-12-20'), previous)).toBe(false)
    expect(followedGoal(null, previous)).toBe(false)
  })
})

describe('checkTrack, after a change from a followed goal', () => {
  // Stalled at 80 kg on a cut, followed: the goal goes 250 kcal lower `daysAgo` days ago.
  const plan = planOf({ ...M, maintenanceShift: -250 })
  const previous = { kcal: plan.result.kcal + 250 }

  /** 30 days stalled at 80 kg, then `kgPerWeek` since the change. */
  function changed(changeDaysAgo: number, kgPerWeek: number): TrackWeight[] {
    return Array.from({ length: 30 }, (_, i) => {
      const back = 29 - i
      const since = Math.max(0, changeDaysAgo - back)
      return { date: daysAgo(back), weightKg: 80 + (kgPerWeek / 7) * since + NOISE[i % 7]! / 3 }
    })
  }
  const run = (changeDaysAgo: number, kgPerWeek: number, followed = true) =>
    checkTrack({ plan, goalStart: daysAgo(changeDaysAgo), followedPrevious: followed ? previous : null, weights: changed(changeDaysAgo, kgPerWeek), today: TODAY })

  it('waits 3 days for a first look', () => {
    expect(run(1, -1.5)).toMatchObject({ status: 'waiting', waiting: { reason: 'firstLook', days: 2 } })
  })

  it('sees the body react from day 3, and says when the full verdict comes', () => {
    expect(run(4, -2)).toMatchObject({ status: 'firstLook', reacting: true, fullIn: 6 })
  })

  it('sees no reaction when the weight stays where it was', () => {
    expect(run(4, 0)).toMatchObject({ status: 'firstLook', reacting: false })
  })

  it('gives the full verdict 10 days after the change, without the water days', () => {
    expect(run(10, -0.4)).toMatchObject({ status: 'verdict', from: daysAgo(10) })
  })

  it('waits as usual when the previous goal wasn\'t followed', () => {
    expect(run(4, -2, false)).toMatchObject({ status: 'waiting', waiting: { reason: 'early' } })
  })

  it('waits as usual after a break that ended after the change', () => {
    const afterBreak = planOf({ ...M, maintenanceShift: -250, trackFrom: daysAgo(2) })
    const c = checkTrack({ plan: afterBreak, goalStart: daysAgo(6), followedPrevious: previous, weights: changed(6, -2), today: TODAY })
    expect(c).toMatchObject({ status: 'waiting', waiting: { reason: 'early' } })
  })
})
