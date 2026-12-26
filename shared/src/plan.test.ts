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
