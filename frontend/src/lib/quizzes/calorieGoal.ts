import type { TFunction } from 'i18next'
import type { Quiz, QuizField } from '.'

const LB_PER_KG = 2.20462

/** Ranges the calorie maths accepts. */
const LIMITS = {
  age: { min: 18, max: 100 },
  heightCm: { min: 120, max: 230 },
  heightFt: { min: 4, max: 7 },
  heightIn: { min: 0, max: 11 },
  weightKg: { min: 30, max: 300 },
  weightLb: { min: Math.ceil(30 * LB_PER_KG), max: Math.floor(300 * LB_PER_KG) },
  steps: { min: 0, max: 50000 },
}

const ACTIVITY_LEVELS = ['sedentary', 'light', 'moderate', 'very', 'extra'] as const
type ActivityLevel = (typeof ACTIVITY_LEVELS)[number]

/**
 * The least average daily steps of each level, from the lowest up: a rough mapping of the
 * levels' descriptions to walking, about 5,000 steps a level.
 */
const STEP_LEVELS: readonly { level: ActivityLevel; minSteps: number }[] = [
  { level: 'sedentary', minSteps: 0 },
  { level: 'light', minSteps: 5000 },
  { level: 'moderate', minSteps: 10000 },
  { level: 'very', minSteps: 15000 },
  { level: 'extra', minSteps: 20000 },
]

/** The activity level that daily steps land in, or null for a number out of range. */
function levelForSteps(steps: number): ActivityLevel | null {
  if (!Number.isInteger(steps) || steps < LIMITS.steps.min || steps > LIMITS.steps.max) return null
  return STEP_LEVELS.findLast(({ minSteps }) => steps >= minSteps)?.level ?? null
}

/** Weekly pace, as a share of body weight. */
const GOAL_PRESETS = ['aggressiveCut', 'cut', 'leanCut', 'maintain', 'leanBulk', 'bulk'] as const

/** Seven questions to a daily calorie target: the body, how it moves, the pace. */
export function calorieGoalQuiz(t: TFunction): Quiz {
  return {
    title: t('quizzes.calorieGoal.title'),
    doneTo: '/track',
    initialAnswers: { unit: 'metric', sex: 'male', activityBy: 'steps', level: 'moderate', steps: 7000, goal: 'maintain' },
    questions: (answers) => {
      const metric = answers.unit !== 'imperial'
      const stepsLevel = typeof answers.steps === 'number' ? levelForSteps(answers.steps) : null
      const height: QuizField[] = metric
        ? [{ id: 'heightCm', kind: 'number', label: t('quizzes.calorieGoal.height.label'), hideLabel: true, unit: t('quizzes.units.cm'), integer: true, ...LIMITS.heightCm }]
        : [
            { id: 'heightFt', kind: 'number', label: t('quizzes.calorieGoal.height.feet'), unit: t('quizzes.units.ft'), integer: true, ...LIMITS.heightFt },
            { id: 'heightIn', kind: 'number', label: t('quizzes.calorieGoal.height.inches'), unit: t('quizzes.units.in'), integer: true, optional: true, ...LIMITS.heightIn },
          ]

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
              : { id: 'weightLb', kind: 'number', label: t('quizzes.calorieGoal.weight.label'), hideLabel: true, unit: t('quizzes.units.lb'), ...LIMITS.weightLb },
          ],
        },
        {
          id: 'activity',
          title: t('quizzes.calorieGoal.activity.title'),
          hint: t('quizzes.calorieGoal.activity.hint'),
          fields: [
            {
              id: 'activityBy',
              kind: 'choice',
              look: 'segmented',
              label: t('quizzes.calorieGoal.activity.by.label'),
              hideLabel: true,
              options: [
                { value: 'steps', label: t('quizzes.calorieGoal.activity.by.steps') },
                { value: 'level', label: t('quizzes.calorieGoal.activity.by.level') },
              ],
            },
            answers.activityBy !== 'level'
              ? {
                  id: 'steps',
                  kind: 'number',
                  label: t('quizzes.calorieGoal.activity.steps'),
                  unit: t('quizzes.units.steps'),
                  integer: true,
                  ...LIMITS.steps,
                  hint: stepsLevel
                    ? t('quizzes.calorieGoal.activity.stepsLevel', { level: t(`quizzes.calorieGoal.activity.levels.${stepsLevel}.label`) })
                    : undefined,
                }
              : {
                  id: 'level',
                  kind: 'choice',
                  label: t('quizzes.calorieGoal.activity.levelLabel'),
                  hideLabel: true,
                  options: ACTIVITY_LEVELS.map((level) => ({
                    value: level,
                    label: t(`quizzes.calorieGoal.activity.levels.${level}.label`),
                    description: t(`quizzes.calorieGoal.activity.levels.${level}.description`),
                  })),
                },
          ],
        },
        {
          id: 'goal',
          title: t('quizzes.calorieGoal.goal.title'),
          hint: t('quizzes.calorieGoal.goal.hint'),
          fields: [
            {
              id: 'goal',
              kind: 'choice',
              label: t('quizzes.calorieGoal.goal.label'),
              hideLabel: true,
              options: GOAL_PRESETS.map((preset) => ({
                value: preset,
                label: t(`quizzes.calorieGoal.goal.presets.${preset}.label`),
                description: t(`quizzes.calorieGoal.goal.presets.${preset}.description`),
              })),
            },
          ],
        },
      ]
    },
    // TODO: compute the target and save it.
    save: async (answers) => {
      console.log('[quiz] calorie goal answers', answers)
    },
  }
}
