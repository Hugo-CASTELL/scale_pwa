import { describe, expect, it } from 'vitest'
import { computePlan } from './computePlan.ts'
import { planData, planEntry, type PlanData } from './plan.ts'

const data: PlanData = {
  unit: 'metric',
  sex: 'male',
  birthYear: 2001,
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
const base = { from: '2026-12-25', updatedAt: 1, deletedAt: null }

describe('planEntry', () => {
  it('takes a plan', () => {
    expect(planEntry.safeParse({ ...base, data, result: computePlan(data, 2026) }).success).toBe(true)
  })

  it('takes a stop: no data, no result', () => {
    expect(planEntry.safeParse({ ...base, data: null, result: null }).success).toBe(true)
  })

  it('refuses half a stop', () => {
    expect(planEntry.safeParse({ ...base, data, result: null }).success).toBe(false)
    expect(planEntry.safeParse({ ...base, data: null, result: computePlan(data, 2026) }).success).toBe(false)
  })
})

describe('workout styles', () => {
  const refine = (gym: string, cardio: string) => ({
    ...data,
    refine: {
      bodyFat: null,
      lifts: true,
      gym: { by: 'style', perWeek: 3, style: gym, minutes: 60 },
      cardio: { by: 'style', perWeek: 2, style: cardio, minutes: 45 },
    },
  })

  it('reads the styles of older plans as the new ones', () => {
    const parsed = planData.parse(refine('hypertrophy', 'zone45'))
    expect(parsed.refine?.gym).toMatchObject({ style: 'steady' })
    expect(parsed.refine?.cardio).toMatchObject({ style: 'hard' })
    expect(planData.parse(refine('strength', 'zone12')).refine?.cardio).toMatchObject({ style: 'easy' })
  })

  it('refuses an unknown style', () => {
    expect(planData.safeParse(refine('yoga', 'easy')).success).toBe(false)
  })
})

describe('steps of a refined plan', () => {
  const refine = { bodyFat: null, lifts: false, gym: null, cardio: null }

  it('come from activity, which then has to be by steps', () => {
    expect(planData.safeParse({ ...data, refine }).success).toBe(true)
    expect(planData.safeParse({ ...data, activity: { by: 'level', level: 'moderate' }, refine }).success).toBe(false)
  })

  it('move out of refine in older plans, where they were the ones counted', () => {
    const older = { ...data, activity: { by: 'level', level: 'moderate' }, refine: { ...refine, steps: 9000 } }
    const parsed = planData.parse(older)
    expect(parsed.activity).toEqual({ by: 'steps', steps: 9000 })
    expect(parsed.refine).toEqual(refine)
  })
})

describe('goal set by hand', () => {
  const { manual: _, ...older } = data

  it('is null in older plans', () => {
    expect(planData.parse(older).manual).toBeNull()
  })

  it('takes calories or macros within the limits', () => {
    expect(planData.safeParse({ ...data, manual: { by: 'kcal', kcal: 2000 } }).success).toBe(true)
    expect(planData.safeParse({ ...data, manual: { by: 'macros', protein: 150, fat: 70, carbs: 250 } }).success).toBe(true)
  })

  it('refuses calories out of range, from grams too', () => {
    expect(planData.safeParse({ ...data, manual: { by: 'kcal', kcal: 500 } }).success).toBe(false)
    expect(planData.safeParse({ ...data, manual: { by: 'kcal', kcal: 1800.5 } }).success).toBe(false)
    expect(planData.safeParse({ ...data, manual: { by: 'macros', protein: 50, fat: 10, carbs: 50 } }).success).toBe(false)
  })
})

describe('maintenance shift and trackFrom', () => {
  const { maintenanceShift: _shift, trackFrom: _from, ...older } = data

  it('default to 0 and null in older plans', () => {
    expect(planData.parse(older)).toMatchObject({ maintenanceShift: 0, trackFrom: null })
  })

  it('take a whole shift within ±500 and a local day', () => {
    expect(planData.safeParse({ ...data, maintenanceShift: -500, trackFrom: '2027-01-10' }).success).toBe(true)
    expect(planData.safeParse({ ...data, maintenanceShift: 550 }).success).toBe(false)
    expect(planData.safeParse({ ...data, maintenanceShift: 12.5 }).success).toBe(false)
    expect(planData.safeParse({ ...data, trackFrom: '10/01/2027' }).success).toBe(false)
  })
})
