import type { TFunction } from 'i18next'
import { CARDIO_STYLES, GYM_STYLES, LIMITS, type CardioStyle, type GymStyle, type PlanData, type PlanRefine, type Session } from '@scale/shared'
import type { Quiz, QuizAnswers, QuizContext, QuizField, QuizOption, QuizQuestion } from '.'
import { keptShift } from './keptShift'

type Kind = 'gym' | 'cardio'

/**
 * The styles of each kind of workout, lightest first. Their intensity is in shared's MET; the
 * minutes are asked, 60 for lifting and 45 for cardio to start with.
 */
const STYLES = { gym: GYM_STYLES, cardio: CARDIO_STYLES } as const satisfies Record<Kind, readonly string[]>
const DEFAULT_MINUTES = { gym: 60, cardio: 45 } as const satisfies Record<Kind, number>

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
function styleOptions(t: TFunction, kind: Kind): QuizOption[] {
  return kind === 'gym'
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
 * One kind of workout: how often, then the active calories a watch gives or, without one, the
 * style and length. The fields that stay come first, so only the bottom of the question changes
 * with the switch.
 */
function sessionQuestion(t: TFunction, kind: Kind, answers: QuizAnswers): QuizQuestion {
  const k = `quizzes.refineGoal.${kind}` as const
  const watch = answers[`${kind}Watch`] === 'yes'
  const fields: QuizField[] = [
    { id: `${kind}PerWeek`, kind: 'number', label: t('quizzes.refineGoal.session.perWeek'), unit: t('quizzes.refineGoal.session.perWeekUnit'), integer: true, ...LIMITS.sessionsPerWeek },
    yesNo(t, `${kind}Watch`, t('quizzes.refineGoal.session.watch')),
    ...(watch
      ? [
          {
            id: `${kind}Kcal`,
            kind: 'number',
            label: t('quizzes.refineGoal.session.kcal'),
            unit: t('quizzes.units.kcal'),
            integer: true,
            ...LIMITS.sessionKcal,
            hint: t('quizzes.refineGoal.session.kcalHint'),
          } as const,
        ]
      : [
          { id: `${kind}Style`, kind: 'choice', label: t('quizzes.refineGoal.session.style'), hideLabel: true, options: styleOptions(t, kind) } as const,
          { id: `${kind}Minutes`, kind: 'number', label: t('quizzes.refineGoal.session.minutes'), unit: t('quizzes.units.min'), integer: true, ...LIMITS.sessionMinutes } as const,
        ]),
  ]
  return { id: kind, title: t(`${k}.title`), hint: t(`${k}.hint`), fields }
}

/** Ticked kinds of workout. Nothing ticked leaves no answer: an empty list. */
function exerciseOf(answers: QuizAnswers): string[] {
  return Array.isArray(answers.exercise) ? answers.exercise : []
}

/** The answers of a kind of workout the plan has, to start from. */
function sessionAnswers(kind: Kind, session: Session<string> | null): QuizAnswers {
  if (!session) return {}
  return session.by === 'watch'
    ? { [`${kind}PerWeek`]: session.perWeek, [`${kind}Watch`]: 'yes', [`${kind}Kcal`]: session.kcal }
    : { [`${kind}PerWeek`]: session.perWeek, [`${kind}Watch`]: 'no', [`${kind}Style`]: session.style, [`${kind}Minutes`]: session.minutes }
}

/** The first answers: the plan's refine, else the defaults. */
function initialAnswers(plan: PlanData): QuizAnswers {
  const answers: QuizAnswers = {
    knowsBodyFat: 'no',
    steps: plan.activity.by === 'steps' ? plan.activity.steps : 7000,
    gymPerWeek: 3,
    gymStyle: 'steady',
    gymMinutes: DEFAULT_MINUTES.gym,
    gymWatch: 'no',
    cardioPerWeek: 2,
    cardioStyle: 'easy',
    cardioMinutes: DEFAULT_MINUTES.cardio,
    cardioWatch: 'no',
  }
  const { refine } = plan
  if (!refine) return answers
  return {
    ...answers,
    ...(refine.bodyFat === null ? {} : { knowsBodyFat: 'yes', bodyFat: refine.bodyFat }),
    exercise: [...(refine.gym ? ['lifting'] : []), ...(refine.cardio ? ['cardio'] : [])],
    ...sessionAnswers('gym', refine.gym),
    ...sessionAnswers('cardio', refine.cardio),
  }
}

function sessionOf<Style extends string>(kind: Kind, answers: QuizAnswers): Session<Style> {
  const perWeek = answers[`${kind}PerWeek`] as number
  return answers[`${kind}Watch`] === 'yes'
    ? { by: 'watch', perWeek, kcal: answers[`${kind}Kcal`] as number }
    : { by: 'style', perWeek, style: answers[`${kind}Style`] as Style, minutes: answers[`${kind}Minutes`] as number }
}

/** Sharper calorie maths than the calorie goal quiz: body fat, strength training, steps and workouts. */
export function refineGoalQuiz(t: TFunction, { plan }: QuizContext & { plan: PlanData }): Quiz {
  // Given in the calorie goal quiz, and not asked again. Picking a level there gave no steps: ask them here.
  const knownSteps = plan.activity.by === 'steps' ? plan.activity.steps : null
  return {
    title: t('quizzes.refineGoal.title'),
    intro: { title: t('quizzes.refineGoal.intro.title'), body: t('quizzes.refineGoal.intro.body') },
    initialAnswers: initialAnswers(plan),
    questions: (answers) => {
      const exercise = exerciseOf(answers)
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
      ]
      if (knownSteps === null) {
        questions.push({
          id: 'steps',
          title: t('quizzes.refineGoal.steps.title'),
          hint: t('quizzes.refineGoal.steps.hint'),
          fields: [{ id: 'steps', kind: 'number', label: t('quizzes.refineGoal.steps.label'), unit: t('quizzes.units.steps'), integer: true, ...LIMITS.steps }],
        })
      }
      if (exercise.includes('lifting')) questions.push(sessionQuestion(t, 'gym', answers))
      if (exercise.includes('cardio')) questions.push(sessionQuestion(t, 'cardio', answers))
      return questions
    },
    // Only refine changes, and the steps if asked: the body, the pace and the macros rules stay.
    toPlan: (answers) => {
      const exercise = exerciseOf(answers)
      const refine: PlanRefine = {
        bodyFat: answers.knowsBodyFat === 'yes' ? (answers.bodyFat as number) : null,
        // Ticking lifting says it: Tinsley's equation, and more protein suggested.
        lifts: exercise.includes('lifting'),
        gym: exercise.includes('lifting') ? sessionOf<GymStyle>('gym', answers) : null,
        cardio: exercise.includes('cardio') ? sessionOf<CardioStyle>('cardio', answers) : null,
      }
      // Steps asked here, for want of them, replace the activity level.
      const activity = knownSteps === null ? { by: 'steps' as const, steps: answers.steps as number } : plan.activity
      // Its new calories replace a goal set by hand. A break stays: it isn't about the calories.
      return { ...plan, activity, refine, manual: null, maintenanceShift: keptShift(plan, { activity, refine }) }
    },
  }
}
