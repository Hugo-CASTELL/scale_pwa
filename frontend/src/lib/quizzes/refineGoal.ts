import type { TFunction } from 'i18next'
import type { Quiz, QuizAnswers, QuizField, QuizOption, QuizQuestion } from '.'
import { STEPS_LIMITS, stepsLevelHint } from './activity'

/** Ranges the calorie maths accepts. */
const LIMITS = {
  bodyFat: { min: 3, max: 60 },
  steps: STEPS_LIMITS,
  // At least one: the kind of workout was ticked.
  sessionsPerWeek: { min: 1, max: 14 },
  sessionKcal: { min: 0, max: 3000 },
}

type Session = 'gym' | 'cardio'

/**
 * The styles of each kind of workout, lightest first. For the calorie maths, they are scale's
 * light, moderate and hard intensities (MET gym 3.5 / 5 / 6, cardio 5 / 7 / 10), for sessions
 * of scale's default length: 60 min of lifting, 45 min of cardio.
 */
const STYLES = {
  gym: ['strength', 'hypertrophy', 'circuit'],
  cardio: ['zone12', 'zone3', 'zone45'],
} as const satisfies Record<Session, readonly string[]>

/** A yes/no pill switch. */
function yesNo(t: TFunction, id: string, label: string): QuizField {
  return {
    id,
    kind: 'choice',
    look: 'segmented',
    label,
    options: [
      { value: 'yes', label: t('quizzes.refineGoal.yes') },
      { value: 'no', label: t('quizzes.refineGoal.no') },
    ],
  }
}

/** The style cards of a kind of workout. Apart for each kind, so that every text key is checked. */
function styleOptions(t: TFunction, session: Session): QuizOption[] {
  return session === 'gym'
    ? STYLES.gym.map((style) => ({
        value: style,
        label: t(`quizzes.refineGoal.gym.styles.${style}.label`),
        description: t(`quizzes.refineGoal.gym.styles.${style}.description`),
      }))
    : STYLES.cardio.map((style) => ({
        value: style,
        label: t(`quizzes.refineGoal.cardio.styles.${style}.label`),
        description: t(`quizzes.refineGoal.cardio.styles.${style}.description`),
      }))
}

/**
 * One kind of workout: how often, then the calories a watch gives or, without one, the style.
 * The fields that stay come first, so only the bottom of the question changes with the switch.
 */
function sessionQuestion(t: TFunction, session: Session, answers: QuizAnswers): QuizQuestion {
  const k = `quizzes.refineGoal.${session}` as const
  const fields: QuizField[] = [
    { id: `${session}PerWeek`, kind: 'number', label: t('quizzes.refineGoal.session.perWeek'), unit: t('quizzes.refineGoal.session.perWeekUnit'), integer: true, ...LIMITS.sessionsPerWeek },
    yesNo(t, `${session}Watch`, t('quizzes.refineGoal.session.watch')),
    answers[`${session}Watch`] === 'yes'
      ? { id: `${session}Kcal`, kind: 'number', label: t('quizzes.refineGoal.session.kcal'), unit: t('quizzes.units.kcal'), integer: true, ...LIMITS.sessionKcal }
      : {
          id: `${session}Style`,
          kind: 'choice',
          label: t('quizzes.refineGoal.session.style'),
          hideLabel: true,
          options: styleOptions(t, session),
        },
  ]
  return { id: session, title: t(`${k}.title`), hint: t(`${k}.hint`), fields }
}

/**
 * Sharper calorie maths than the calorie goal quiz: body fat, strength training, steps and
 * workouts, and whether the target is the same every day or follows the type of day.
 */
export function refineGoalQuiz(t: TFunction): Quiz {
  return {
    title: t('quizzes.refineGoal.title'),
    doneTo: '/track',
    initialAnswers: {
      knowsBodyFat: 'no',
      split: 'even',
      steps: 7000,
      minSteps: 6000,
      gymPerWeek: 3,
      gymStyle: 'hypertrophy',
      gymWatch: 'no',
      cardioPerWeek: 2,
      cardioStyle: 'zone3',
      cardioWatch: 'no',
    },
    questions: (answers) => {
      const exercise = Array.isArray(answers.exercise) ? answers.exercise : []
      const lifting = exercise.includes('lifting')
      const cardio = exercise.includes('cardio')
      const byDay = answers.split === 'byDay'

      const questions: QuizQuestion[] = [
        {
          id: 'bodyFat',
          title: t('quizzes.refineGoal.bodyFat.title'),
          hint: t('quizzes.refineGoal.bodyFat.hint'),
          fields: [
            yesNo(t, 'knowsBodyFat', t('quizzes.refineGoal.bodyFat.knows')),
            ...(answers.knowsBodyFat === 'yes'
              ? [{ id: 'bodyFat', kind: 'number', label: t('quizzes.refineGoal.bodyFat.label'), unit: '%', ...LIMITS.bodyFat } as const]
              : []),
          ],
        },
        {
          id: 'athlete',
          title: t('quizzes.refineGoal.athlete.title'),
          hint: t('quizzes.refineGoal.athlete.hint'),
          fields: [
            {
              id: 'athlete',
              kind: 'choice',
              label: t('quizzes.refineGoal.athlete.label'),
              hideLabel: true,
              options: [
                { value: 'yes', label: t('quizzes.refineGoal.athlete.yes'), description: t('quizzes.refineGoal.athlete.yesDescription') },
                { value: 'no', label: t('quizzes.refineGoal.athlete.no'), description: t('quizzes.refineGoal.athlete.noDescription') },
              ],
            },
          ],
        },
        {
          id: 'exercise',
          title: t('quizzes.refineGoal.exercise.title'),
          hint: t('quizzes.refineGoal.exercise.hint'),
          fields: [
            {
              id: 'exercise',
              kind: 'multi',
              label: t('quizzes.refineGoal.exercise.label'),
              hideLabel: true,
              optional: true,
              options: [
                { value: 'lifting', label: t('quizzes.refineGoal.exercise.lifting'), description: t('quizzes.refineGoal.exercise.liftingDescription') },
                { value: 'cardio', label: t('quizzes.refineGoal.exercise.cardio'), description: t('quizzes.refineGoal.exercise.cardioDescription') },
              ],
            },
          ],
        },
        {
          id: 'split',
          title: t('quizzes.refineGoal.split.title'),
          hint: t('quizzes.refineGoal.split.hint'),
          fields: [
            {
              id: 'split',
              kind: 'choice',
              label: t('quizzes.refineGoal.split.label'),
              hideLabel: true,
              options: [
                { value: 'even', label: t('quizzes.refineGoal.split.even'), description: t('quizzes.refineGoal.split.evenDescription') },
                { value: 'byDay', label: t('quizzes.refineGoal.split.byDay'), description: t('quizzes.refineGoal.split.byDayDescription') },
              ],
            },
          ],
        },
        byDay
          ? {
              id: 'steps',
              title: t('quizzes.refineGoal.steps.title'),
              hint: t('quizzes.refineGoal.steps.minHint'),
              fields: [{ id: 'minSteps', kind: 'number', label: t('quizzes.refineGoal.steps.minLabel'), unit: t('quizzes.units.steps'), integer: true, ...LIMITS.steps }],
            }
          : {
              id: 'steps',
              title: t('quizzes.refineGoal.steps.title'),
              hint: t('quizzes.refineGoal.steps.hint'),
              fields: [
                {
                  id: 'steps',
                  kind: 'number',
                  label: t('quizzes.refineGoal.steps.label'),
                  unit: t('quizzes.units.steps'),
                  integer: true,
                  ...LIMITS.steps,
                  hint: stepsLevelHint(t, answers.steps),
                },
              ],
            },
      ]

      if (lifting) questions.push(sessionQuestion(t, 'gym', answers))
      if (cardio) questions.push(sessionQuestion(t, 'cardio', answers))
      return questions
    },
    // TODO: compute the refined target and save it.
    save: async (answers) => {
      console.log('[quiz] refine goal answers', answers)
    },
  }
}
