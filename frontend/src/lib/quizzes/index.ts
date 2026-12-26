import type { TFunction } from 'i18next'
import type { PlanData } from '@scale/shared'
import { calorieGoalQuiz } from './calorieGoal'
import { macrosQuiz } from './macros'
import { refineGoalQuiz } from './refineGoal'

export type QuizOption = {
  value: string
  label: string
  /** A line under the label. */
  description?: string
  /** A short figure at the end, like "1.6 g/kg". */
  aside?: string
}

type BaseField = {
  /** Key of the answer in the answers object. Unique within a quiz. */
  id: string
  /** Read by screen readers. Shown unless `hideLabel`: hide it when the question's title says it all. */
  label: string
  hideLabel?: boolean
  /** Lets the question be left without this answer. */
  optional?: boolean
}

export type QuizField = BaseField &
  (
    /** cards: large cards, one per line. segmented: a small pill switch, for a short either/or. */
    | { kind: 'choice'; options: QuizOption[]; look?: 'cards' | 'segmented' }
    | { kind: 'multi'; options: QuizOption[] }
    | {
        kind: 'number'
        unit?: string
        min: number
        max: number
        integer?: boolean
        placeholder?: string
        /** A line under the field, as the answer changes (built from the answers, like the rest). */
        hint?: string
      }
  )

/** One screen of the quiz: a title, then one or more fields. */
export type QuizQuestion = {
  id: string
  title: string
  /** A line under the title. */
  hint?: string
  fields: QuizField[]
}

/** choice: the option's value. multi: the values ticked. number: the number typed. */
export type QuizAnswer = string | string[] | number

/** Answers by field id. A field not answered yet has no key. */
export type QuizAnswers = Record<string, QuizAnswer>

/** What a quiz starts from: its first answers come from the current plan. */
export type QuizContext = {
  plan: PlanData | null
  /** Today's logged weight, else the latest one. */
  weightKg: number | null
}

export type Quiz = {
  title: string
  /** The first slide, with no question: what this part is about, in the quiz's playful tone. */
  intro: { title: string; body: string }
  /** Answers already given when the quiz opens: preselected choices, starting numbers. */
  initialAnswers: QuizAnswers
  /**
   * The questions, from the answers so far: a field can depend on an earlier answer (cm or ft
   * and in, after the units), and a question's fields on its own choice (level or steps).
   */
  questions: (answers: QuizAnswers) => QuizQuestion[]
  /**
   * The plan with this quiz's part changed, from the answers to the fields shown. Only the
   * answers: the maths is computePlan's, on the whole plan.
   */
  toPlan: (answers: QuizAnswers) => PlanData
  /** Done on "Use this goal", once the plan is saved. Throw to show an error. */
  afterSave?: (plan: PlanData) => Promise<void>
}

/** Whether a number is a valid answer to the field. */
export function inRange(field: Extract<QuizField, { kind: 'number' }>, value: number): boolean {
  return value >= field.min && value <= field.max && (!field.integer || Number.isInteger(value))
}

function isFieldAnswered(field: QuizField, answer: QuizAnswer | undefined): boolean {
  if (answer === undefined) return field.optional === true
  switch (field.kind) {
    case 'choice':
      return typeof answer === 'string' && field.options.some((option) => option.value === answer)
    case 'multi':
      return Array.isArray(answer) && (answer.length > 0 || field.optional === true)
    case 'number':
      return typeof answer === 'number' && inRange(field, answer)
  }
}

/** Whether every field of the question is answered: the user may go on. */
export function isAnswered(question: QuizQuestion, answers: QuizAnswers): boolean {
  return question.fields.every((field) => isFieldAnswered(field, answers[field.id]))
}

/**
 * Only the answers to fields the questions show. Drops what a changed choice hid, like the
 * steps typed before choosing "by description".
 */
export function shownAnswers(questions: QuizQuestion[], answers: QuizAnswers): QuizAnswers {
  const shown: QuizAnswers = {}
  for (const field of questions.flatMap((question) => question.fields)) {
    if (answers[field.id] !== undefined) shown[field.id] = answers[field.id]
  }
  return shown
}

/** The calorie goal quiz creates the plan; the others change a part of it, so they need one. */
export type QuizEntry =
  | { needsPlan?: false; build: (t: TFunction, context: QuizContext) => Quiz }
  | { needsPlan: true; build: (t: TFunction, context: QuizContext & { plan: PlanData }) => Quiz }

/** Every quiz, by the id in its URL (`/quizz/:quizId`). Built with `t` so that its text is translated. */
export const quizzes = {
  'calorie-goal': { build: calorieGoalQuiz },
  'refine-goal': { needsPlan: true, build: refineGoalQuiz },
  macros: { needsPlan: true, build: macrosQuiz },
} as const satisfies Record<string, QuizEntry>

export type QuizId = keyof typeof quizzes

/** The quiz `id`, from the plan so far: null when it needs a plan and there is none. */
export function buildQuiz(id: QuizId, t: TFunction, { plan, weightKg }: QuizContext): Quiz | null {
  const entry: QuizEntry = quizzes[id]
  if (entry.needsPlan !== true) return entry.build(t, { plan, weightKg })
  return plan ? entry.build(t, { plan, weightKg }) : null
}

/** Whether the quiz changes a part of a plan, so needs one to start from. */
export function needsPlan(id: QuizId): boolean {
  const entry: QuizEntry = quizzes[id]
  return entry.needsPlan === true
}

/** All the quizzes one after the other, at `/quizz/plan`: the order a plan is built in. */
export const PLAN_FLOW = ['calorie-goal', 'refine-goal', 'macros'] as const satisfies readonly QuizId[]

export function isQuizId(id: string | undefined): id is QuizId {
  return id !== undefined && Object.hasOwn(quizzes, id)
}
