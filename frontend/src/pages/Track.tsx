import { useId, useState } from 'react'
import { ChevronDown, Pencil, RotateCcw, Trash2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button as AriaButton, Dialog, Heading } from 'react-aria-components'
import { useNavigate } from 'react-router'
import ActionMenu from '../components/ActionMenu'
import AdjustGoalForm from '../components/AdjustGoalForm'
import { Button } from '../components/Buttons'
import CenteredModal from '../components/CenteredModal'
import OnTrack from '../components/OnTrack'
import PlanFigures from '../components/PlanFigures'
import QuizLinks from '../components/QuizLinks'
import Section from '../components/Section'
import WeighIn from '../components/WeighIn'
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
      // Once stopped, Track has no plan and this card, dialog included, goes away with it.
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

/** The daily goal, unfolding to how it was found. Setting it by hand, redoing or stopping it: in the "…" menu. */
function PlanCard({ plan }: { plan: Plan }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const figuresId = useId()
  const [dialog, setDialog] = useState<'adjust' | 'stop' | null>(null)
  const closeDialog = () => setDialog(null)
  const onOpenChange = (open: boolean) => !open && closeDialog()

  return (
    <div className="flex flex-col">
      {/* Folded by default: the daily goal is what matters day to day. Not a <details>: the menu
          sits between the goal and the chevron, and a button can't go in a <summary>. */}
      <div className="flex items-center gap-2">
        <AriaButton
          aria-expanded={open}
          aria-controls={figuresId}
          onPress={() => setOpen(!open)}
          className="-mx-1 flex min-w-0 flex-1 cursor-pointer flex-col items-start rounded-sm px-1 text-left outline-none data-[focus-visible]:outline-2 data-[focus-visible]:outline-accent"
        >
          <span className="flex items-baseline gap-2">
            <span className="font-display text-3xl font-semibold tracking-[-0.03em]">{plan.result.kcal}</span>
            <span className="text-sm text-ink-2">{t('quizResult.kcalPerDay')}</span>
          </span>
          {plan.data.manual && <span className="text-xs text-ink-2">{t('track.setByHand')}</span>}
          <span className="sr-only">{t('track.planDetails')}</span>
        </AriaButton>
        <ActionMenu
          label={t('track.planActions')}
          items={[
            { id: 'adjust', label: t('track.adjust'), icon: Pencil, onAction: () => setDialog('adjust') },
            // Every quiz again, one after the other.
            { id: 'redo', label: t('track.redoQuiz'), icon: RotateCcw, onAction: () => void navigate('/quizz/plan', { state: { fromApp: true } }) },
            { id: 'stop', label: t('track.stopGoal'), icon: Trash2, tone: 'danger', onAction: () => setDialog('stop') },
          ]}
        />
        {/* Also folds and unfolds, for a tap on the chevron. Hidden from screen readers and
            the tab order: the goal above already is the toggle. */}
        <AriaButton aria-hidden excludeFromTabOrder onPress={() => setOpen(!open)} className="-mr-1 flex cursor-pointer p-1 outline-none">
          <ChevronDown className={`size-5 shrink-0 text-ink-2 transition duration-150 ${open ? 'rotate-180' : ''}`} />
        </AriaButton>
      </div>
      <div id={figuresId} hidden={!open}>
        <PlanFigures plan={plan.data} result={plan.result} className="mt-3" />
      </div>
      <CenteredModal isOpen={dialog === 'adjust'} onOpenChange={onOpenChange}>
        <Dialog className="outline-none">
          <AdjustGoalForm plan={plan} close={closeDialog} />
        </Dialog>
      </CenteredModal>
      <CenteredModal isOpen={dialog === 'stop'} onOpenChange={onOpenChange}>
        <Dialog role="alertdialog" className="outline-none">
          <StopGoalForm close={closeDialog} />
        </Dialog>
      </CenteredModal>
    </div>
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
        {/* With or without a plan: weights logged before the quiz still help it. */}
        <WeighIn />
      </Section>
      <OnTrack />
      <Section title={t('track.graphsHeading')} card={false}>
        <WeightGraph />
      </Section>
    </main>
  )
}
