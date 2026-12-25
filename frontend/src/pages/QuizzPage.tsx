import { useEffect, useMemo, useState } from 'react'
import { ChevronLeft, X } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Navigate, useLocation, useNavigate, useParams } from 'react-router'
import { Button, CircleButton } from '../components/Buttons'
import QuizProgress from '../components/quiz/QuizProgress'
import QuizQuestionView from '../components/quiz/QuizQuestionView'
import { isAnswered, quizzes, shownAnswers, type Quiz, type QuizAnswer, type QuizAnswers } from '../lib/quizzes'

/** Full-screen quiz at `/quizz/:quizId`. No Header or Footer: the cross leaves it. */
export default function QuizzPage() {
  const { quizId } = useParams()
  const { t } = useTranslation()
  const build = quizId ? quizzes[quizId] : undefined
  const quiz = useMemo(() => build?.(t), [build, t])

  if (!quiz) return <Navigate to="/more" replace />
  // Keyed: another quiz starts over.
  return <QuizRunner key={quizId} quiz={quiz} />
}

function QuizRunner({ quiz }: { quiz: Quiz }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const location = useLocation()
  const [index, setIndex] = useState(0)
  // Every answer, kept here until the last question saves them all at once.
  const [answers, setAnswers] = useState<QuizAnswers>(() => quiz.initialAnswers ?? {})
  const [saving, setSaving] = useState(false)
  const [saveFailed, setSaveFailed] = useState(false)

  // Rebuilt from the answers: a question's fields can depend on them.
  const questions = useMemo(() => quiz.questions(answers), [quiz, answers])
  const question = questions[Math.min(index, questions.length - 1)]
  const isLast = index >= questions.length - 1
  const canGoOn = isAnswered(question, answers)

  useEffect(() => {
    document.title = quiz.title
  }, [quiz.title])

  function close() {
    // Opened by URL or after signing in: there is no app page to go back to.
    const fromApp = (location.state as { fromApp?: boolean } | null)?.fromApp
    if (fromApp) void navigate(-1)
    else void navigate(quiz.doneTo, { replace: true })
  }

  function setAnswer(fieldId: string, answer: QuizAnswer | undefined) {
    setAnswers((answers) => {
      const { [fieldId]: _, ...rest } = answers
      return answer === undefined ? rest : { ...rest, [fieldId]: answer }
    })
  }

  function back() {
    setSaveFailed(false)
    setIndex((index) => index - 1)
  }

  async function next() {
    if (!canGoOn || saving) return
    if (!isLast) {
      setIndex((index) => index + 1)
      return
    }
    setSaving(true)
    setSaveFailed(false)
    try {
      await quiz.save(shownAnswers(questions, answers))
    } catch (error) {
      console.error('[quiz] could not save the answers', error)
      setSaveFailed(true)
      setSaving(false)
      return
    }
    void navigate(quiz.doneTo, { replace: true })
  }

  return (
    <main className="flex h-svh flex-col gap-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))]">
      <h1 className="sr-only">{quiz.title}</h1>
      <header className="relative flex shrink-0 items-center gap-3 px-page">
        <div>
          {index === 0 ? (
            <CircleButton variant="discrete" icon={X} label={t('quiz.close')} onPress={close} className="-ml-2.5" />
          ) : (
            <CircleButton variant="discrete" icon={ChevronLeft} label={t('quiz.back')} onPress={back} className="-ml-2.5" />
          )}
        </div>
        {/* Centred on the screen, not in the space the button leaves: left-1/2 puts its left edge
            in the middle, the translate pulls it back by half its own width. */}
        <div className="absolute top-1/2 left-1/2 flex w-1/3 -translate-x-1/2 -translate-y-1/2">
          <QuizProgress
            value={index + 1}
            total={questions.length}
            label={t('quiz.progress', { current: index + 1, total: questions.length })}
          />
        </div>
      </header>

      <form
        className="flex min-h-0 flex-1 flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault()
          void next()
        }}
      >
        {/* Centred while it fits. Taller, its fields shrink and scroll, under a title that stays. */}
        <div className="flex min-h-0 flex-1 flex-col justify-center px-page">
          {/* Keyed: each question starts with its own field state (and focus). */}
          <QuizQuestionView key={question.id} question={question} answers={answers} onChange={setAnswer} />
        </div>

        <div className="flex shrink-0 flex-col gap-3 px-page">
          {saveFailed && (
            <p role="alert" className="rounded-xl bg-alert-soft p-3 text-sm text-alert">
              {t('quiz.saveFailed')}
            </p>
          )}
          <Button type="submit" className="w-full" isDisabled={!canGoOn || saving}>
            {isLast ? t('quiz.finish') : t('quiz.next')}
          </Button>
        </div>
      </form>
    </main>
  )
}
