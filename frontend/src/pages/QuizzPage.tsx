import { useEffect, useMemo, useState } from 'react'
import { ChevronLeft, X } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Navigate, useLocation, useNavigate, useParams, useSearchParams } from 'react-router'
import type { PlanData } from '@scale/shared'
import { Button, CircleButton } from '../components/Buttons'
import ConsentDialog from '../components/ConsentDialog'
import Dot from '../components/Dot'
import QuizProgress from '../components/quiz/QuizProgress'
import QuizQuestionView from '../components/quiz/QuizQuestionView'
import QuizResult from '../components/quiz/QuizResult'
import { hasCurrentConsent, useMe } from '../lib/auth'
import { setFriendPlan, useFriendPlan } from '../lib/friendPlan'
import { todayLocal } from '../lib/logTime'
import { computeToday, planOn, savePlan, usePlans } from '../lib/plans'
import {
  buildQuiz,
  isAnswered,
  isQuizId,
  needsPlan,
  PLAN_FLOW,
  shownAnswers,
  type Quiz,
  type QuizAnswer,
  type QuizAnswers,
  type QuizId,
  type QuizQuestion,
} from '../lib/quizzes'
import { weightHint } from '../lib/weights'

/** What the router carries to the page. */
type QuizState = {
  /** Opened from an app page: the cross goes back to it. */
  fromApp?: boolean
}

/** Where to go when there is no app page to go back to. */
const DONE_TO = '/track'

/**
 * Full-screen quizzes. No Header or Footer: the cross leaves.
 * `/quizz/plan`: every quiz one after the other, then one result. `/quizz/:quizId`: one quiz
 * alone (standalone), to change its part of a plan, with a cross on every screen.
 * `?for=friend`: for someone else, from their plan in memory (friendPlan.ts), and never saved.
 */
export default function QuizzPage() {
  const { quizId } = useParams()
  const [params] = useSearchParams()
  const flow: readonly QuizId[] | null = quizId === 'plan' ? PLAN_FLOW : isQuizId(quizId) ? [quizId] : null
  if (!flow) return <Navigate to="/more" replace />
  // Keyed: another quiz starts over.
  return params.get('for') === 'friend' ? <FriendQuiz key={quizId} flow={flow} /> : <OwnQuiz key={quizId} flow={flow} />
}

/** The user's own quizzes: start from their plan and weight, and save. */
function OwnQuiz({ flow }: { flow: readonly QuizId[] }) {
  const location = useLocation()
  const plans = usePlans()
  const [weightKg, setWeightKg] = useState<number | null | undefined>(undefined)

  useEffect(() => {
    let current = true
    weightHint(todayLocal())
      .then(({ logged, previous }) => current && setWeightKg(logged ?? previous))
      .catch((error: unknown) => {
        console.warn('[quiz] could not read the weight', error)
        if (current) setWeightKg(null)
      })
    return () => {
      current = false
    }
  }, [])

  // Saving would replace a plan the user can't see: no quiz without the plans.
  if (plans.status === 'error') return <PlansUnreadable />
  if (plans.status === 'loading' || weightKg === undefined) return null

  const current = planOn(plans.plans, todayLocal())
  if (needsPlan(flow[0]!) && !current) return <Navigate to="/quizz/plan" replace state={location.state} />
  return <FlowRunner flow={flow} startPlan={current?.data ?? null} weightKg={weightKg} previousKcal={current?.result.kcal ?? null} friend={false} />
}

/**
 * For someone else: from their plan so far, so any quiz can be taken again for them. Blank for a
 * new friend: nothing from the user's own plan or weights.
 */
function FriendQuiz({ flow }: { flow: readonly QuizId[] }) {
  const location = useLocation()
  const friendPlan = useFriendPlan()
  // Opened by URL or after a reload, which forgets the friend's plan: start it again.
  if (needsPlan(flow[0]!) && !friendPlan) return <Navigate to="/quizz/plan?for=friend" replace state={location.state} />
  return <FlowRunner flow={flow} startPlan={friendPlan} weightKg={null} previousKcal={null} friend />
}

function PlansUnreadable() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  return (
    <main className="mx-auto flex min-h-svh w-full max-w-sm flex-col justify-center gap-4 px-page">
      <p role="alert" className="rounded-xl bg-alert-soft p-3 text-sm text-alert">
        {t('quiz.plansReadFailed')}
      </p>
      <Button className="w-full" onPress={() => void navigate(DONE_TO, { replace: true })}>
        {t('quiz.close')}
      </Button>
    </main>
  )
}

/** A quiz of the flow, built from the plan the ones before it made, with its answers so far. */
type Part = {
  quiz: Quiz
  questions: QuizQuestion[]
  answers: QuizAnswers
  /** The plan once every question of this part is answered: what the next part starts from. */
  plan: PlanData | null
}

/** On a part's intro slide (`index` -1), or on one of its questions. */
type Position = { part: number; index: number }

type FlowRunnerProps = {
  flow: readonly QuizId[]
  /** Read once: the quizzes keep the plan they started from, even after a new one is saved. */
  startPlan: PlanData | null
  weightKg: number | null
  previousKcal: number | null
  friend: boolean
}

function FlowRunner({ flow, startPlan: initialPlan, weightKg, previousKcal, friend }: FlowRunnerProps) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const location = useLocation()
  const me = useMe()
  const [startPlan] = useState(initialPlan)
  const [position, setPosition] = useState<Position>({ part: 0, index: -1 })
  // Each part's answers, once one of them was changed: until then, the part's initial answers,
  // which follow what the parts before it say.
  const [edited, setEdited] = useState<(QuizAnswers | undefined)[]>([])
  const [showResult, setShowResult] = useState(false)
  const [saving, setSaving] = useState(false)
  const [saveFailed, setSaveFailed] = useState(false)
  const [askConsent, setAskConsent] = useState(false)

  const standalone = flow.length === 1
  const fromApp = (location.state as QuizState | null)?.fromApp
  const upTo = showResult ? flow.length - 1 : position.part

  // Each part from the plan the parts before it make: refine sees the calorie goal's steps,
  // macros whether the person lifts and cuts. Rebuilt with every answer, which is cheap.
  const parts = useMemo(() => {
    const built: Part[] = []
    let plan = startPlan
    for (let i = 0; i <= upTo; i++) {
      const quiz = buildQuiz(flow[i]!, t, { plan, weightKg })
      if (!quiz) break
      const answers = edited[i] ?? quiz.initialAnswers
      const questions = quiz.questions(answers)
      const complete = questions.every((question) => isAnswered(question, answers))
      const partPlan = complete ? quiz.toPlan(shownAnswers(questions, answers)) : null
      built.push({ quiz, questions, answers, plan: partPlan })
      plan = partPlan
    }
    return built
  }, [flow, startPlan, weightKg, t, edited, upTo])

  const part = parts[Math.min(position.part, parts.length - 1)]!
  const onIntro = position.index === -1
  const question = part.questions[Math.min(Math.max(position.index, 0), part.questions.length - 1)]!
  const lastPart = position.part >= flow.length - 1
  const lastQuestion = position.index >= part.questions.length - 1
  const canGoOn = onIntro || isAnswered(question, part.answers)
  const atStart = position.part === 0 && onIntro && !showResult

  const plan = showResult ? (parts.at(-1)?.plan ?? null) : null
  const result = useMemo(() => (plan ? computeToday(plan) : null), [plan])

  // For a friend, the result is their plan from now on (in memory only): any quiz taken again for
  // them starts from it.
  useEffect(() => {
    if (friend && plan) setFriendPlan(plan)
  }, [friend, plan])

  useEffect(() => {
    document.title = part.quiz.title
  }, [part.quiz.title])

  function close() {
    // Opened by URL or after signing in: there is no app page to go back to.
    if (fromApp) void navigate(-1)
    else void navigate(DONE_TO, { replace: true })
  }

  function setAnswer(fieldId: string, answer: QuizAnswer | undefined) {
    const index = position.part
    const { [fieldId]: _, ...rest } = part.answers
    const answers = answer === undefined ? rest : { ...rest, [fieldId]: answer }
    setEdited((edited) => Object.assign([...edited], { [index]: answers }))
  }

  function back() {
    setSaveFailed(false)
    if (showResult) setShowResult(false)
    else if (!onIntro) setPosition({ part: position.part, index: position.index - 1 })
    else if (position.part > 0) {
      const previous = parts[position.part - 1]!
      setPosition({ part: position.part - 1, index: previous.questions.length - 1 })
    }
  }

  function next() {
    if (!canGoOn) return
    if (onIntro || !lastQuestion) setPosition({ part: position.part, index: position.index + 1 })
    else if (!lastPart) setPosition({ part: position.part + 1, index: -1 })
    else setShowResult(true)
  }

  /** `consented`: just agreed in the dialog, before `me` shows it. */
  async function save(consented = false) {
    if (!plan || saving) return
    // A plan is data the consent of version 1 didn't name: ask first.
    if (!consented && !hasCurrentConsent(me)) {
      setAskConsent(true)
      return
    }
    setSaving(true)
    setSaveFailed(false)
    try {
      await savePlan(plan)
      for (const { quiz } of parts) await quiz.afterSave?.(plan)
    } catch (error) {
      console.error('[quiz] could not save the plan', error)
      setSaveFailed(true)
      setSaving(false)
      return
    }
    close()
  }

  // The intro counts as the first step of its part.
  const step = position.index + 2
  const steps = part.questions.length + 1

  return (
    <main className="flex h-svh flex-col gap-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))]">
      <h1 className="sr-only">{part.quiz.title}</h1>
      <header className="relative flex shrink-0 items-center justify-between gap-3 px-page">
        {atStart ? (
          <CircleButton variant="discrete" icon={X} label={t('quiz.close')} onPress={close} className="-ml-2.5" />
        ) : (
          <CircleButton variant="discrete" icon={ChevronLeft} label={t('quiz.back')} onPress={back} className="-ml-2.5" />
        )}
        {/* Centred on the screen, not in the space the buttons leave: left-1/2 puts its left edge
            in the middle, the translate pulls it back by half its own width. */}
        {!showResult && (
          <div className={`absolute top-1/2 left-1/2 flex -translate-x-1/2 -translate-y-1/2 ${standalone ? 'w-1/3' : 'w-1/2'}`}>
            <QuizProgress
              value={step}
              total={steps}
              part={position.part}
              parts={flow.length}
              label={
                standalone
                  ? t('quiz.progress', { current: step, total: steps })
                  : t('quiz.progressPart', { part: position.part + 1, parts: flow.length, current: step, total: steps })
              }
            />
          </div>
        )}
        {/* One quiz alone is a quick change: it can be left from any screen. */}
        {standalone && !atStart && <CircleButton variant="discrete" icon={X} label={t('quiz.close')} onPress={close} className="-mr-2.5" />}
      </header>

      {plan && result ? (
        <QuizResult
          plan={plan}
          result={result}
          previousKcal={previousKcal}
          saving={saving}
          friend={friend}
          saveFailed={saveFailed}
          onSave={() => void save()}
          onDone={close}
        />
      ) : (
        <form
          className="flex min-h-0 flex-1 flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault()
            next()
          }}
        >
          {/* Centred while it fits. Taller, its fields shrink and scroll, under a title that stays. */}
          <div className="flex min-h-0 flex-1 flex-col justify-center px-page">
            {onIntro ? (
              <div key={`intro-${position.part}`} className="flex flex-col gap-3">
                <h2 className="font-display text-3xl font-semibold tracking-[-0.04em] text-balance">
                  {part.quiz.intro.title}
                  <Dot />
                </h2>
                <p className="text-ink-2">{part.quiz.intro.body}</p>
              </div>
            ) : (
              // Keyed: each question starts with its own field state (and focus).
              <QuizQuestionView key={`${position.part}-${question.id}`} question={question} answers={part.answers} onChange={setAnswer} />
            )}
          </div>

          <div className="flex shrink-0 flex-col gap-3 px-page">
            <Button type="submit" className="w-full" isDisabled={!canGoOn} autoFocus={onIntro}>
              {onIntro ? t('quiz.start') : lastPart && lastQuestion ? t('quiz.finish') : t('quiz.next')}
            </Button>
          </div>
        </form>
      )}
      {!friend && (
        <ConsentDialog
          isOpen={askConsent}
          onClose={() => setAskConsent(false)}
          onAgreed={() => {
            setAskConsent(false)
            void save(true)
          }}
        />
      )}
    </main>
  )
}
