import type { TFunction } from 'i18next'
import type { QuizAnswer } from '.'

export const ACTIVITY_LEVELS = ['sedentary', 'light', 'moderate', 'very', 'extra'] as const
export type ActivityLevel = (typeof ACTIVITY_LEVELS)[number]

/** Average daily steps the calorie maths accepts. */
export const STEPS_LIMITS = { min: 0, max: 50000 }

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
export function levelForSteps(steps: number): ActivityLevel | null {
  if (!Number.isInteger(steps) || steps < STEPS_LIMITS.min || steps > STEPS_LIMITS.max) return null
  return STEP_LEVELS.findLast(({ minSteps }) => steps >= minSteps)?.level ?? null
}

/** "That's Moderately active", under a steps field, or nothing while the answer isn't a valid number. */
export function stepsLevelHint(t: TFunction, steps: QuizAnswer | undefined): string | undefined {
  const level = typeof steps === 'number' ? levelForSteps(steps) : null
  if (!level) return undefined
  return t('quizzes.calorieGoal.activity.stepsLevel', { level: t(`quizzes.calorieGoal.activity.levels.${level}.label`) })
}
