import type { TFunction } from 'i18next'
import {
  ACTIVITY_LEVELS,
  cmToFtIn,
  ftInToCm,
  kgToLb,
  lbToKg,
  LIMITS,
  PACE_RATES,
  PACES,
  UNDERWEIGHT_BMI,
  type ActivityLevel,
  type Pace,
  type PlanData,
} from '@scale/shared'
import { thisYear, todayLocal } from '../logTime'
import { logWeight, weightHint } from '../weights'
import type { Quiz, QuizAnswers, QuizContext, QuizField } from '.'
import { keptShift } from './keptShift'

/**
 * The height fields: narrower than the plan accepts (LIMITS.heightCm), which also has to take
 * any feet and inches. 4 ft is about 122 cm.
 */
const HEIGHT = {
  cm: { min: 120, max: 230 },
  ft: { min: 4, max: 7 },
  in: { min: 0, max: 11 },
}
const WEIGHT_LB = { min: Math.ceil(kgToLb(LIMITS.weightKg.min)), max: Math.floor(kgToLb(LIMITS.weightKg.max)) }

const round2 = (n: number) => Math.round(n * 100) / 100

/** Weight in kg and height in cm from the answers, in either unit; null while not answered. */
function body(answers: QuizAnswers): { kg: number; cm: number } | null {
  const metric = answers.unit !== 'imperial'
  const { heightCm, heightFt, heightIn, weightKg, weightLb } = answers
  const cm = metric
    ? typeof heightCm === 'number' ? heightCm : null
    : typeof heightFt === 'number' ? ftInToCm(heightFt, typeof heightIn === 'number' ? heightIn : 0) : null
  const kg = metric ? (typeof weightKg === 'number' ? weightKg : null) : typeof weightLb === 'number' ? lbToKg(weightLb) : null
  return cm === null || kg === null ? null : { kg: round2(kg), cm: round2(cm) }
}

/** The first answers: the current plan's, with the weight logged since. */
function initialAnswers({ plan, weightKg }: QuizContext): QuizAnswers {
  const answers: QuizAnswers = { unit: 'metric', sex: 'male', activityBy: 'steps', level: 'moderate', steps: 7000, goal: 'maintain' }
  const kg = weightKg ?? plan?.weightKg
  if (plan) {
    Object.assign(answers, { unit: plan.unit, sex: plan.sex, age: thisYear() - plan.birthYear, goal: plan.pace })
    if (plan.activity.by === 'steps') Object.assign(answers, { activityBy: 'steps', steps: plan.activity.steps })
    else Object.assign(answers, { activityBy: 'level', level: plan.activity.level })
    if (plan.unit === 'imperial') {
      const { ft, inch } = cmToFtIn(plan.heightCm)
      Object.assign(answers, { heightFt: ft, heightIn: inch })
    } else {
      answers.heightCm = Math.round(plan.heightCm)
    }
  }
  if (kg !== undefined && kg !== null) {
    if (answers.unit === 'imperial') answers.weightLb = Math.round(kgToLb(kg) * 10) / 10
    else answers.weightKg = round2(kg)
  }
  return answers
}

/** Seven questions to a daily calorie target: the body, how it moves, the pace. */
export function calorieGoalQuiz(t: TFunction, context: QuizContext): Quiz {
  const { plan } = context

  return {
    title: t('quizzes.calorieGoal.title'),
    intro: { title: t('quizzes.calorieGoal.intro.title'), body: t('quizzes.calorieGoal.intro.body') },
    initialAnswers: initialAnswers(context),
    questions: (answers) => {
      const metric = answers.unit !== 'imperial'
      const height: QuizField[] = metric
        ? [{ id: 'heightCm', kind: 'number', label: t('quizzes.calorieGoal.height.label'), hideLabel: true, unit: t('quizzes.units.cm'), integer: true, ...HEIGHT.cm }]
        : [
            { id: 'heightFt', kind: 'number', label: t('quizzes.calorieGoal.height.feet'), unit: t('quizzes.units.ft'), integer: true, ...HEIGHT.ft },
            { id: 'heightIn', kind: 'number', label: t('quizzes.calorieGoal.height.inches'), unit: t('quizzes.units.in'), integer: true, optional: true, ...HEIGHT.in },
          ]
      const measured = body(answers)
      const underweight = measured !== null && measured.kg / (measured.cm / 100) ** 2 < UNDERWEIGHT_BMI
      const refined = plan?.refine != null
      const byLevel = !refined && answers.activityBy === 'level'

      return [
        {
          id: 'units',
          title: t('quizzes.calorieGoal.units.title'),
          hint: t('quizzes.calorieGoal.units.hint'),
          fields: [
            {
              id: 'unit',
              kind: 'choice',
              label: t('quizzes.calorieGoal.units.label'),
              hideLabel: true,
              options: [
                { value: 'metric', label: t('quizzes.calorieGoal.units.metric'), aside: 'kg · cm' },
                { value: 'imperial', label: t('quizzes.calorieGoal.units.imperial'), aside: 'lb · ft · in' },
              ],
            },
          ],
        },
        {
          id: 'sex',
          title: t('quizzes.calorieGoal.sex.title'),
          hint: t('quizzes.calorieGoal.sex.hint'),
          fields: [
            {
              id: 'sex',
              kind: 'choice',
              label: t('quizzes.calorieGoal.sex.label'),
              hideLabel: true,
              options: [
                { value: 'female', label: t('quizzes.calorieGoal.sex.female') },
                { value: 'male', label: t('quizzes.calorieGoal.sex.male') },
              ],
            },
          ],
        },
        {
          id: 'age',
          title: t('quizzes.calorieGoal.age.title'),
          hint: t('quizzes.calorieGoal.age.hint'),
          fields: [{ id: 'age', kind: 'number', label: t('quizzes.calorieGoal.age.label'), hideLabel: true, unit: t('quizzes.units.years'), integer: true, ...LIMITS.age }],
        },
        {
          id: 'height',
          title: t('quizzes.calorieGoal.height.title'),
          hint: t('quizzes.calorieGoal.height.hint'),
          fields: height,
        },
        {
          id: 'weight',
          title: t('quizzes.calorieGoal.weight.title'),
          hint: t('quizzes.calorieGoal.weight.hint'),
          fields: [
            metric
              ? { id: 'weightKg', kind: 'number', label: t('quizzes.calorieGoal.weight.label'), hideLabel: true, unit: t('quizzes.units.kg'), ...LIMITS.weightKg }
              : { id: 'weightLb', kind: 'number', label: t('quizzes.calorieGoal.weight.label'), hideLabel: true, unit: t('quizzes.units.lb'), ...WEIGHT_LB },
          ],
        },
        {
          id: 'activity',
          title: t('quizzes.calorieGoal.activity.title'),
          // Steps count walking only, a description counts everything: say which.
          hint: refined
            ? t('quizzes.calorieGoal.activity.refinedHint')
            : byLevel
              ? t('quizzes.calorieGoal.activity.levelHint')
              : t('quizzes.calorieGoal.activity.stepsHint'),
          fields: [
            // A refined goal adds its workouts to the steps: a level would count them twice.
            ...(refined ? [] : [{
              id: 'activityBy',
              kind: 'choice',
              look: 'segmented',
              label: t('quizzes.calorieGoal.activity.by.label'),
              hideLabel: true,
              options: [
                { value: 'steps', label: t('quizzes.calorieGoal.activity.by.steps') },
                { value: 'level', label: t('quizzes.calorieGoal.activity.by.level') },
              ],
            } satisfies QuizField]),
            byLevel
              ? {
                  id: 'level',
                  kind: 'choice',
                  label: t('quizzes.calorieGoal.activity.levelLabel'),
                  hideLabel: true,
                  options: ACTIVITY_LEVELS.map((level) => ({
                    value: level,
                    label: t(`quizzes.calorieGoal.activity.levels.${level}.label`),
                    description: t(`quizzes.calorieGoal.activity.levels.${level}.description`),
                  })),
                }
              : { id: 'steps', kind: 'number', label: t('quizzes.calorieGoal.activity.steps'), unit: t('quizzes.units.steps'), integer: true, ...LIMITS.steps },
          ],
        },
        {
          id: 'goal',
          title: t('quizzes.calorieGoal.goal.title'),
          hint: underweight ? t('quizzes.calorieGoal.goal.underweightHint') : t('quizzes.calorieGoal.goal.hint'),
          fields: [
            {
              id: 'goal',
              kind: 'choice',
              label: t('quizzes.calorieGoal.goal.label'),
              hideLabel: true,
              // computePlan would apply no cut anyway: don't offer one.
              options: PACES.filter((pace) => !underweight || PACE_RATES[pace] >= 0).map((pace) => ({
                value: pace,
                label: t(`quizzes.calorieGoal.goal.presets.${pace}.label`),
                description: t(`quizzes.calorieGoal.goal.presets.${pace}.description`),
              })),
            },
          ],
        },
      ]
    },
    // Keeps what the other quizzes set: refine and macros. A goal set by hand gives way to the new
    // one, and so does a break: a new goal starts the check again anyway.
    toPlan: (answers) => {
      const measured = body(answers)
      if (!measured) throw new Error('No height or weight')
      const activity: PlanData['activity'] =
        plan?.refine == null && answers.activityBy === 'level'
          ? { by: 'level', level: answers.level as ActivityLevel }
          : { by: 'steps', steps: answers.steps as number }
      const refine = plan?.refine ?? null
      return {
        unit: answers.unit === 'imperial' ? 'imperial' : 'metric',
        sex: answers.sex === 'female' ? 'female' : 'male',
        birthYear: thisYear() - (answers.age as number),
        heightCm: measured.cm,
        weightKg: measured.kg,
        pace: answers.goal as Pace,
        activity,
        refine,
        macros: plan?.macros ?? null,
        manual: null,
        maintenanceShift: keptShift(plan, { activity, refine }),
        trackFrom: null,
      }
    },
    // The weight typed is today's weight: log it, unless today already has it.
    afterSave: async (saved) => {
      const today = todayLocal()
      const { logged } = await weightHint(today)
      if (logged !== saved.weightKg) await logWeight(today, saved.weightKg)
    },
  }
}
