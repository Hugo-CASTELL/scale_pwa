import { useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Dialog, DialogTrigger, Heading } from 'react-aria-components'
import { useNavigate } from 'react-router'
import { Button } from '../components/Buttons'
import CenteredModal from '../components/CenteredModal'
import PlanFigures from '../components/PlanFigures'
import QuizLinks from '../components/QuizLinks'
import Section from '../components/Section'
import WeightGraph from '../components/WeightGraph'
import { todayLocal } from '../lib/logTime'
import { planOn, stopPlan, usePlans, type Plan } from '../lib/plans'

/** Asks before stopping the goal: the Food Log stops showing it from today. */
function StopGoalForm({ close }: { close: () => void }) {
  const { t } = useTranslation()
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)

  async function confirm() {
    setBusy(true)
    setFailed(false)
    try {
      // Once stopped, Track has no plan and this dialog's trigger goes away with it.
      await stopPlan()
      close()
    } catch (error) {
      console.warn('[track] could not stop the goal', error)
      setFailed(true)
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <Heading slot="title" className="font-display text-2xl font-semibold tracking-[-0.03em]">
        {t('track.stopTitle')}
      </Heading>
      <p className="text-sm">{t('track.stopBody')}</p>
      {failed && (
        <p role="alert" className="rounded-xl bg-alert-soft px-3 py-2 text-sm text-alert">
          {t('track.stopFailed')}
        </p>
      )}
      <div className="flex gap-3">
        <Button variant="secondary" className="flex-1 py-2!" onPress={close} autoFocus>
          {t('track.stopCancel')}
        </Button>
        <Button variant="danger" className="flex-1" isDisabled={busy} onPress={() => void confirm()}>
          {t('track.stopConfirm')}
        </Button>
      </div>
    </div>
  )
}

/** The daily goal, unfolding to how it was found; then redo it or stop it. */
function PlanCard({ plan }: { plan: Plan }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  return (
    <>
      {/* Folded by default: the daily goal is what matters day to day. */}
      <details className="group">
        <summary className="-mx-1 flex cursor-pointer list-none items-center gap-3 rounded-sm px-1 outline-none focus-visible:outline-2 focus-visible:outline-accent [&::-webkit-details-marker]:hidden">
          <span className="flex flex-1 items-baseline gap-2">
            <span className="font-display text-3xl font-semibold tracking-[-0.04em] tabular-nums">{plan.result.kcal}</span>
            <span className="text-sm text-ink-2">{t('quizResult.kcalPerDay')}</span>
          </span>
          <span className="sr-only">{t('track.planDetails')}</span>
          <ChevronDown aria-hidden className="size-5 shrink-0 text-ink-2 transition duration-150 group-open:rotate-180" />
        </summary>
        <PlanFigures plan={plan.data} result={plan.result} className="mt-3" />
      </details>
      <div className="flex gap-3">
        {/* Every quiz again, one after the other. */}
        <Button variant="secondary" className="flex-1 py-2!" onPress={() => void navigate('/quizz/plan', { state: { fromApp: true } })}>
          {t('track.redoQuiz')}
        </Button>
        <DialogTrigger>
          <Button variant="secondary" className="flex-1 py-2! text-alert">
            {t('track.stopGoal')}
          </Button>
          <CenteredModal>
            <Dialog role="alertdialog" className="outline-none">
              {({ close }) => <StopGoalForm close={close} />}
            </Dialog>
          </CenteredModal>
        </DialogTrigger>
      </div>
    </>
  )
}

/**
 * Today's plan, or the quiz that makes one. With a plan, the quizzes are on More ("For you").
 * Nothing while it's read: a few ms.
 */
function PlanSection() {
  const { t } = useTranslation()
  const plans = usePlans()
  if (plans.status === 'loading') return null
  if (plans.status === 'error') {
    return (
      <p role="alert" className="rounded-xl bg-alert-soft p-3 text-sm text-alert">
        {t('track.planReadFailed')}
      </p>
    )
  }
  const plan = planOn(plans.plans, todayLocal())
  return plan ? <PlanCard plan={plan} /> : <QuizLinks hasPlan={false} />
}

export default function Track() {
  const { t } = useTranslation()
  return (
    <main className="flex flex-1 flex-col gap-6 px-page py-6">
      <Section title={t('track.planHeading')}>
        <PlanSection />
      </Section>
      <Section title={t('track.graphsHeading')} card={false}>
        <WeightGraph />
      </Section>
    </main>
  )
}
