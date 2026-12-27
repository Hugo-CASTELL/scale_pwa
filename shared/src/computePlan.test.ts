import { describe, expect, it } from 'vitest'
import { computePlan, splitMacros } from './computePlan.ts'
import type { PlanData, PlanResult } from './plan.ts'
import { cmToFtIn, ftInToCm, kgToLb, lbToKg } from './units.ts'

const YEAR = 2026

/** A man, 25, 180 cm, 80 kg. */
const M: PlanData = {
  unit: 'metric',
  sex: 'male',
  birthYear: YEAR - 25,
  heightCm: 180,
  weightKg: 80,
  pace: 'maintain',
  activity: { by: 'steps', steps: 7000 },
  refine: null,
  macros: null,
  manual: null,
  maintenanceShift: 0,
  trackFrom: null,
}
/** A woman, 35, 160 cm, 55 kg. */
const W: PlanData = { ...M, sex: 'female', birthYear: YEAR - 35, heightCm: 160, weightKg: 55 }

const steps = (n: number): PlanData['activity'] => ({ by: 'steps', steps: n })
const level = (l: 'sedentary' | 'moderate' | 'very'): PlanData['activity'] => ({ by: 'level', level: l })

type Expected = Pick<PlanResult, 'bmr' | 'maintenance' | 'kcal' | 'ratePct' | 'limited'>

function expectPlan(data: PlanData, expected: Expected) {
  const { bmr, maintenance, kcal, ratePct, limited } = computePlan(data, YEAR)
  expect({ bmr, maintenance, kcal, ratePct, limited }).toEqual(expected)
}

const refined1: PlanData = {
  ...M,
  pace: 'cut',
  refine: {
    bodyFat: 15,
    lifts: true,
    gym: { by: 'style', perWeek: 4, style: 'steady', minutes: 60 },
    cardio: { by: 'style', perWeek: 2, style: 'hard', minutes: 45 },
  },
}
const refined2: PlanData = {
  ...M,
  pace: 'leanBulk',
  refine: { bodyFat: 15, lifts: false, gym: { by: 'watch', perWeek: 3, kcal: 250 }, cardio: null },
}

describe('computePlan', () => {
  it('adds steps above the baseline', () => {
    expectPlan(M, { bmr: 1805, maintenance: 2481, kcal: 2481, ratePct: 0, limited: null })
  })

  it('has no jump at a step count', () => {
    const expected = { bmr: 1805, maintenance: 2571, kcal: 2571, ratePct: 0, limited: null }
    expectPlan({ ...M, activity: steps(9999) }, expected)
    expectPlan({ ...M, activity: steps(10000) }, expected)
  })

  it('counts no steps under the baseline', () => {
    expectPlan({ ...M, activity: steps(2000) }, { bmr: 1805, maintenance: 2347, kcal: 2347, ratePct: 0, limited: null })
  })

  it('applies a cut from an activity level', () => {
    expectPlan({ ...M, activity: level('moderate'), pace: 'cut' }, { bmr: 1805, maintenance: 2798, kcal: 2358, ratePct: -0.5, limited: null })
  })

  it('caps the deficit at 25% of maintenance', () => {
    expectPlan({ ...M, activity: level('very'), pace: 'aggressiveCut' }, { bmr: 1805, maintenance: 3114, kcal: 2335, ratePct: -0.88, limited: 'cap' })
  })

  it('keeps a cut above the BMR', () => {
    expectPlan({ ...M, activity: level('sedentary'), pace: 'aggressiveCut' }, { bmr: 1805, maintenance: 2347, kcal: 1805, ratePct: -0.62, limited: 'floor' })
  })

  it('keeps a cut above the minimum for women', () => {
    expectPlan({ ...W, activity: level('sedentary'), pace: 'aggressiveCut' }, { bmr: 1214, maintenance: 1578, kcal: 1214, ratePct: -0.6, limited: 'floor' })
  })

  it('applies no cut when underweight', () => {
    const data: PlanData = { ...W, birthYear: YEAR - 22, heightCm: 170, weightKg: 50, pace: 'cut' }
    expectPlan(data, { bmr: 1292, maintenance: 1758, kcal: 1758, ratePct: 0, limited: 'underweight' })
  })

  it('applies no cut when maintenance is under the minimum', () => {
    const data: PlanData = { ...M, birthYear: YEAR - 80, heightCm: 150, weightKg: 45, activity: level('sedentary'), pace: 'cut' }
    const result = computePlan(data, YEAR)
    expectPlan(data, { bmr: 993, maintenance: 1290, kcal: 1290, ratePct: 0, limited: 'floor' })
    expect(Object.is(result.ratePct, -0)).toBe(false)
  })

  it('uses Tinsley, steps and styled sessions when refined', () => {
    expectPlan(refined1, { bmr: 2045, maintenance: 3010, kcal: 2570, ratePct: -0.5, limited: null })
  })

  it('uses Katch-McArdle and watch calories when refined', () => {
    expectPlan(refined2, { bmr: 1839, maintenance: 2632, kcal: 2852, ratePct: 0.25, limited: null })
  })

  it('splits macros from the rounded calories', () => {
    const r1 = computePlan({ ...refined1, macros: { proteinPerKg: 2.2, fat: { by: 'perKg', value: 1 } } }, YEAR)
    expect(r1.macros).toEqual({ protein: 176, fat: 80, carbs: 287 })
    const r2 = computePlan({ ...refined2, macros: { proteinPerKg: 1.8, fat: { by: 'percent', value: 30 } } }, YEAR)
    expect(r2.macros).toEqual({ protein: 144, fat: 95, carbs: 355 })
  })

  it('has no macros without rules', () => {
    expect(computePlan(M, YEAR).macros).toBeNull()
  })
})

describe('computePlan, set by hand', () => {
  const rules = { proteinPerKg: 2, fat: { by: 'perKg', value: 1 } } as const

  it('takes the calories, keeps the computed ones, and gives their pace', () => {
    const r = computePlan({ ...M, manual: { by: 'kcal', kcal: 2000 } }, YEAR)
    // Maintenance 2481: 481 kcal a day under it.
    expect(r).toMatchObject({ bmr: 1805, maintenance: 2481, kcal: 2000, computedKcal: 2481, limited: null, macros: null })
    expect(r.ratePct).toBe(-0.55)
  })

  it('splits the calories by the macro rules', () => {
    const r = computePlan({ ...M, macros: rules, manual: { by: 'kcal', kcal: 2000 } }, YEAR)
    expect(r.macros).toEqual({ protein: 160, fat: 80, carbs: 160 })
  })

  it('takes no limit: a cut under the floor stays', () => {
    const r = computePlan({ ...M, pace: 'aggressiveCut', manual: { by: 'kcal', kcal: 1000 } }, YEAR)
    expect(r).toMatchObject({ kcal: 1000, limited: null })
  })

  it('gives the calories of macros in grams, over the rules', () => {
    const r = computePlan({ ...M, macros: rules, manual: { by: 'macros', protein: 150, fat: 70, carbs: 250 } }, YEAR)
    expect(r).toMatchObject({ kcal: 2230, macros: { protein: 150, fat: 70, carbs: 250 }, computedKcal: 2481 })
    expect(r.warnings).toEqual({ proteinCapped: false, fatTrimmed: false, lowFat: false })
  })

  it('warns of little fat in grams', () => {
    const r = computePlan({ ...M, manual: { by: 'macros', protein: 150, fat: 30, carbs: 300 } }, YEAR)
    expect(r.warnings.lowFat).toBe(true)
  })

  it('has no computed calories when nothing is set by hand', () => {
    expect(computePlan(M, YEAR).computedKcal).toBeNull()
  })
})

describe('computePlan, maintenance shift', () => {
  it('moves the maintenance and the goal from steps', () => {
    expectPlan({ ...M, pace: 'cut', maintenanceShift: -200 }, { bmr: 1805, maintenance: 2281, kcal: 1841, ratePct: -0.5, limited: null })
  })

  it('moves the maintenance and the goal from a level', () => {
    expectPlan({ ...M, activity: level('moderate'), pace: 'cut', maintenanceShift: 150 }, { bmr: 1805, maintenance: 2948, kcal: 2508, ratePct: -0.5, limited: null })
  })

  it('gives a goal set by hand its pace from the corrected maintenance', () => {
    // 2481 - 200 = 2281: 281 kcal a day under it, not 481.
    const r = computePlan({ ...M, manual: { by: 'kcal', kcal: 2000 }, maintenanceShift: -200 }, YEAR)
    expect(r).toMatchObject({ maintenance: 2281, kcal: 2000, computedKcal: 2281 })
    expect(r.ratePct).toBe(-0.32)
  })
})

describe('splitMacros', () => {
  it('trims fat when protein and fat ask for too much', () => {
    expect(splitMacros(1200, 70, { proteinPerKg: 2.2, fat: { by: 'perKg', value: 1.3 } })).toEqual({
      macros: { protein: 154, fat: 65, carbs: 0 },
      warnings: { proteinCapped: false, fatTrimmed: true, lowFat: false },
    })
  })

  it('caps protein when it asks for more than the calories', () => {
    expect(splitMacros(1500, 300, { proteinPerKg: 3.3, fat: { by: 'perKg', value: 1 } })).toEqual({
      macros: { protein: 375, fat: 0, carbs: 0 },
      warnings: { proteinCapped: true, fatTrimmed: false, lowFat: true },
    })
  })
})

describe('units', () => {
  it('converts both ways', () => {
    expect(lbToKg(kgToLb(80))).toBeCloseTo(80, 10)
    expect(ftInToCm(7, 11)).toBeCloseTo(241.3, 10)
    expect(cmToFtIn(180)).toEqual({ ft: 5, inch: 11 })
  })

  it('never gives 12 inches', () => {
    // 71.65 in: 5 ft 11.65 in rounds up to the next foot.
    expect(cmToFtIn(182)).toEqual({ ft: 6, inch: 0 })
    for (let cm = 100; cm <= 250; cm += 0.1) expect(cmToFtIn(cm).inch).toBeLessThan(12)
  })
})
