// Types only: plan.ts imports this file's values.
import type { ActivityLevel, CardioStyle, GymStyle, MacroSplit, MacroWarnings, Pace, PlanData, PlanMacros, PlanResult, Session } from './plan.ts'

/** Weekly rate of each pace, in % of body weight. */
export const PACE_RATES = {
  aggressiveCut: -1,
  cut: -0.5,
  leanCut: -0.25,
  maintain: 0,
  leanBulk: 0.25,
  bulk: 0.5,
} as const satisfies Record<Pace, number>

/** Maintenance as a multiple of BMR, by the activity level the user picked. */
export const ACTIVITY_MULTIPLIERS = {
  // As BASE_FACTOR: sitting all day with no workouts is the same in both ways of asking.
  sedentary: 1.3,
  light: 1.375,
  moderate: 1.55,
  very: 1.725,
  extra: 1.9,
} as const satisfies Record<ActivityLevel, number>

/** Base of the maintenance built from steps and workouts: digestion and daily living. */
export const BASE_FACTOR = 1.3
/** Daily steps already in BASE_FACTOR: only the ones above it count. */
export const STEP_BASELINE = 2500
/** Stride length, as a share of height. */
export const STRIDE_RATIO = 0.415
/** Net calories of walking, per kg of body weight and km. */
export const WALK_KCAL_PER_KG_KM = 0.5

/** Intensity of each workout style, in METs. */
export const MET = {
  // Strength and hypertrophy alike: sets, then rests.
  steady: 3.5,
  circuit: 6,
  // Zone 1–2.
  easy: 5,
  // Zone 3's value: few hold zone 4–5 (10) for a whole session, and intervals average lower.
  hard: 7,
} as const satisfies Record<GymStyle | CardioStyle, number>

/** Roughly the energy in 1 kg of body weight. */
export const KCAL_PER_KG = 7700
/** The daily deficit or surplus is at most this share of maintenance. */
export const MAX_PACE_SHARE = 0.25
/** A cut doesn't go under this, nor under the BMR, unless maintenance itself is lower. */
export const MIN_KCAL = { male: 1500, female: 1200 } as const
/** Under this BMI, no cut. */
export const UNDERWEIGHT_BMI = 18.5

/** Atwater factors. */
export const KCAL_PER_G = { protein: 4, fat: 9, carbs: 4 } as const
/** Under this, fat may not cover essential fatty acids. */
export const MIN_FAT_G_PER_KG = 0.5
/** Protein in g per kg of body weight a day. */
export const PROTEIN_PRESETS = { baseline: 1.2, active: 1.6, strength: 1.8, cutLifting: 2.2 } as const
/** Fat in g per kg of body weight a day. */
export const FAT_KG_PRESETS = { lower: 0.7, balanced: 1, higher: 1.3 } as const
/** Diet styles: the share of calories from fat, in %. */
export const FAT_PCT_PRESETS = { lowerFat: 20, balanced: 30, lowerCarb: 40, keto: 70 } as const

function bmrOf(data: PlanData, age: number): number {
  const { weightKg: kg, heightCm: cm } = data
  const bodyFat = data.refine?.bodyFat ?? null
  if (bodyFat === null) return 10 * kg + 6.25 * cm - 5 * age + (data.sex === 'male' ? 5 : -161)
  const lean = kg * (1 - bodyFat / 100)
  // Tinsley 2019 is fitted on people who lift; Katch-McArdle on everyone else.
  return data.refine?.lifts ? 25.9 * lean + 284 : 370 + 21.6 * lean
}

/** Net calories of walking, above the steps already in the base. */
function stepsKcal(kg: number, cm: number, steps: number): number {
  const kcalPer1000 = WALK_KCAL_PER_KG_KM * kg * ((STRIDE_RATIO * cm) / 100)
  return (Math.max(0, steps - STEP_BASELINE) / 1000) * kcalPer1000
}

/** A kind of workout's net calories, averaged over the 7 days of the week. */
function sessionsKcal(kg: number, session: Session<GymStyle | CardioStyle> | null): number {
  if (!session) return 0
  const perSession = session.by === 'watch' ? session.kcal : (MET[session.style] - 1) * kg * (session.minutes / 60)
  return (session.perWeek * perSession) / 7
}

/** The formulas' maintenance, corrected by what the weigh-ins showed (`maintenanceShift`). */
function maintenanceOf(data: PlanData, bmr: number): number {
  const { weightKg: kg, heightCm: cm, activity, refine, maintenanceShift: shift } = data
  if (!refine && activity.by === 'level') return bmr * ACTIVITY_MULTIPLIERS[activity.level] + shift
  const steps = activity.by === 'steps' ? activity.steps : 0
  return bmr * BASE_FACTOR + stepsKcal(kg, cm, steps) + sessionsKcal(kg, refine?.gym ?? null) + sessionsKcal(kg, refine?.cardio ?? null) + shift
}

/** The calories of macros in grams. */
export function kcalFromGrams({ protein, fat, carbs }: MacroSplit): number {
  return protein * KCAL_PER_G.protein + fat * KCAL_PER_G.fat + carbs * KCAL_PER_G.carbs
}

const NO_WARNINGS: MacroWarnings = { proteinCapped: false, fatTrimmed: false, lowFat: false }

/** Signed weekly pace, in % of body weight, of a daily surplus or deficit. `|| 0`: never -0. */
function ratePctOf(delta: number, kg: number): number {
  return Math.round(((delta * 7) / KCAL_PER_KG / kg) * 100 * 100) / 100 || 0
}

/**
 * The goal set by hand, over the computed one: the pace is the one it gives, nothing is limited.
 * Calories alone are split by the macro rules; macros in grams give the calories.
 */
function manualResult(data: PlanData, manual: NonNullable<PlanData['manual']>, bmr: number, maintenance: number, computedKcal: number): PlanResult {
  const kg = data.weightKg
  let kcal: number
  let split: { macros: MacroSplit; warnings: MacroWarnings } | null
  if (manual.by === 'kcal') {
    kcal = manual.kcal
    split = data.macros ? splitMacros(kcal, kg, data.macros) : null
  } else {
    const { protein, fat, carbs } = manual
    kcal = kcalFromGrams(manual)
    split = { macros: { protein, fat, carbs }, warnings: { ...NO_WARNINGS, lowFat: fat < MIN_FAT_G_PER_KG * kg } }
  }
  return {
    bmr: Math.round(bmr),
    maintenance: Math.round(maintenance),
    kcal,
    ratePct: ratePctOf(kcal - maintenance, kg),
    limited: null,
    macros: split?.macros ?? null,
    warnings: split?.warnings ?? NO_WARNINGS,
    computedKcal,
  }
}

/**
 * Protein, fat and carbs from a daily target. Each takes what it asks for from what the ones
 * before it left: protein and fat are essential, carbs are not.
 */
export function splitMacros(kcal: number, kg: number, rules: PlanMacros): { macros: MacroSplit; warnings: MacroWarnings } {
  const proteinWanted = rules.proteinPerKg * kg * KCAL_PER_G.protein
  const protein = Math.min(proteinWanted, kcal)
  const fatWanted = rules.fat.by === 'perKg' ? rules.fat.value * kg * KCAL_PER_G.fat : (rules.fat.value / 100) * kcal
  const fat = Math.min(fatWanted, kcal - protein)
  const carbs = kcal - protein - fat
  const proteinCapped = protein < proteinWanted
  return {
    macros: {
      protein: Math.round(protein / KCAL_PER_G.protein),
      fat: Math.round(fat / KCAL_PER_G.fat),
      carbs: Math.round(carbs / KCAL_PER_G.carbs),
    },
    warnings: {
      proteinCapped,
      fatTrimmed: !proteinCapped && fat < fatWanted,
      lowFat: fat / KCAL_PER_G.fat < MIN_FAT_G_PER_KG * kg,
    },
  }
}

/** The daily target of a plan. Pure: `year` gives the age, so that the result doesn't depend on the clock. */
export function computePlan(data: PlanData, year: number): PlanResult {
  const { weightKg: kg, heightCm: cm } = data
  const bmr = bmrOf(data, year - data.birthYear)
  const maintenance = maintenanceOf(data, bmr)

  const rate = PACE_RATES[data.pace]
  const cut = rate < 0
  let delta = ((rate / 100) * kg * KCAL_PER_KG) / 7
  let limited: PlanResult['limited'] = null
  if (cut && kg / (cm / 100) ** 2 < UNDERWEIGHT_BMI) {
    delta = 0
    limited = 'underweight'
  }
  if (Math.abs(delta) > maintenance * MAX_PACE_SHARE) {
    delta = Math.sign(delta) * maintenance * MAX_PACE_SHARE
    limited = 'cap'
  }
  if (cut) {
    const floor = Math.min(maintenance, Math.max(bmr, MIN_KCAL[data.sex]))
    if (maintenance + delta < floor) {
      delta = floor - maintenance
      limited = 'floor'
    }
  }

  const kcal = Math.round(maintenance + delta)
  if (data.manual) return manualResult(data, data.manual, bmr, maintenance, kcal)
  const ratePct = ratePctOf(delta, kg)
  const split = data.macros ? splitMacros(kcal, kg, data.macros) : null

  return {
    bmr: Math.round(bmr),
    maintenance: Math.round(maintenance),
    kcal,
    ratePct,
    limited,
    macros: split?.macros ?? null,
    warnings: split?.warnings ?? NO_WARNINGS,
    computedKcal: null,
  }
}
