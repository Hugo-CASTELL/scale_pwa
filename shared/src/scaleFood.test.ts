import { describe, expect, it } from 'vitest'
import { foodInput, plausibilityProblems, toLabelOutput, type AiLabelAnswer } from './scaleFood.ts'

const answer: AiLabelAnswer = {
  status: 'ok',
  name: 'Oat biscuits',
  brand: 'Acme',
  unit: 'g',
  basis: 'per100',
  servingSize: null,
  kcal: 480,
  kj: 2010,
  protein: 7,
  carbs: 65,
  fat: 20,
}

describe('toLabelOutput', () => {
  it('keeps values printed per 100 as they are', () => {
    expect(toLabelOutput(answer)).toEqual({
      ok: true,
      name: 'Oat biscuits',
      brand: 'Acme',
      unit: 'g',
      kcal: 480,
      protein: 7,
      carbs: 65,
      fat: 20,
    })
  })

  it('converts per serving to per 100', () => {
    const output = toLabelOutput({ ...answer, basis: 'serving', servingSize: 25, kcal: 120, protein: 1.75, carbs: 16.25, fat: 5 })
    expect(output).toMatchObject({ ok: true, kcal: 480, protein: 7, carbs: 65, fat: 20 })
  })

  it('turns kJ into kcal when only kJ is printed', () => {
    const output = toLabelOutput({ ...answer, kcal: null, kj: 2008.32 })
    expect(output).toMatchObject({ ok: true })
    expect(output?.ok && output.kcal).toBeCloseTo(480)
  })

  it('leaves values unknown per serving without a serving size', () => {
    expect(toLabelOutput({ ...answer, basis: 'serving', servingSize: null })).toMatchObject({
      ok: true,
      kcal: null,
      protein: null,
      carbs: null,
      fat: null,
    })
  })

  it('leaves values unknown without a basis', () => {
    expect(toLabelOutput({ ...answer, basis: null })).toMatchObject({ ok: true, kcal: null, fat: null })
  })

  it('keeps missing values missing', () => {
    expect(toLabelOutput({ ...answer, fat: null, kcal: null, kj: null })).toMatchObject({ ok: true, kcal: null, fat: null, protein: 7 })
  })

  it('defaults the unit to grams, and empties blank names', () => {
    expect(toLabelOutput({ ...answer, unit: null, name: '  ', brand: '' })).toMatchObject({ unit: 'g', name: null, brand: null })
  })

  it('reads enum values whatever their case', () => {
    expect(toLabelOutput({ ...answer, unit: 'ML', basis: 'PER100' })).toMatchObject({ ok: true, unit: 'ml' })
  })

  it('passes refusals on', () => {
    expect(toLabelOutput({ ...answer, status: 'not_label' })).toEqual({ ok: false, reason: 'not_label' })
    expect(toLabelOutput({ ...answer, status: 'Unreadable' })).toEqual({ ok: false, reason: 'unreadable' })
  })

  it.each([
    ['a negative value', { fat: -1 }],
    ['a negative serving', { basis: 'serving', servingSize: -30 }],
    ['an infinite value', { kcal: Infinity }],
    ['an unknown status', { status: 'maybe' }],
  ])('refuses %s', (_, change) => {
    expect(toLabelOutput({ ...answer, ...change })).toBeNull()
  })

  it('refuses what is not an answer', () => {
    expect(toLabelOutput(null)).toBeNull()
    expect(toLabelOutput({ status: 'ok' })).toBeNull()
  })
})

describe('plausibilityProblems', () => {
  it('accepts consistent values', () => {
    expect(plausibilityProblems({ kcal: 480, protein: 7, carbs: 65, fat: 20 })).toEqual([])
  })

  it('accepts rounding on small values', () => {
    expect(plausibilityProblems({ kcal: 0, protein: 0.4, carbs: 0.4, fat: 0.4 })).toEqual([])
  })

  it('accepts alcohol, outside the macros', () => {
    // Wine: about 12 g of alcohol per 100 ml.
    expect(plausibilityProblems({ kcal: 85, protein: 0.1, carbs: 2.6, fat: 0 })).toEqual([])
  })

  it('accepts fibre counted in the carbs', () => {
    // Bran: lots of carbs are fibre, at about 2 kcal/g.
    expect(plausibilityProblems({ kcal: 260, protein: 15, carbs: 60, fat: 4 })).toEqual([])
  })

  it('refuses macros over 100', () => {
    expect(plausibilityProblems({ kcal: 700, protein: 40, carbs: 40, fat: 40 })).toContain('macros_over_100')
  })

  it('refuses too many calories', () => {
    expect(plausibilityProblems({ kcal: 900, protein: 10, carbs: 80, fat: 5 })).toEqual(['kcal_too_high'])
  })

  it('refuses too few calories', () => {
    expect(plausibilityProblems({ kcal: 50, protein: 20, carbs: 50, fat: 10 })).toEqual(['kcal_too_low'])
  })
})

describe('foodInput', () => {
  const food = { name: 'Oat biscuits', unit: 'g', kcal: 480, protein: 7, carbs: 65, fat: 20 }

  it('takes a private food without a barcode', () => {
    expect(foodInput.safeParse({ ...food, isPublic: false }).success).toBe(true)
  })

  it('needs a barcode for a public food', () => {
    expect(foodInput.safeParse({ ...food, isPublic: true }).success).toBe(false)
    expect(foodInput.safeParse({ ...food, isPublic: true, gtin: '3017620422003' }).success).toBe(true)
  })

  it.each([
    ['an empty name', { name: ' ' }],
    ['a macro over 100', { fat: 101 }],
    ['more than pure fat', { kcal: 901 }],
    ['a negative value', { protein: -1 }],
    ['a bad barcode', { gtin: 'abc' }],
    ['an unknown unit', { unit: 'oz' }],
  ])('refuses %s', (_, change) => {
    expect(foodInput.safeParse({ ...food, isPublic: false, ...change }).success).toBe(false)
  })
})
