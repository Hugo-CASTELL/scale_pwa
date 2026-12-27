import { useId, useMemo, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Check, ChevronDown, CircleDot, CircleQuestionMark, Hourglass, Scale, TreePalm, TrendingDown, TrendingUp, TriangleAlert, LifeBuoy, Sprout, type LucideIcon } from 'lucide-react'
import { Button as AriaButton, Dialog } from 'react-aria-components'
import { Link } from 'react-router'
import {
  adviseTrack,
  averageEaten,
  canBePlanned,
  checkTrack,
  daysBetween,
  followedFrom,
  followedGoal,
  KEEP_PACE,
  kgToLb,
  previousGoalOf,
  WINDOW_DAYS,
  type PreviousGoal,
  type Eaten,
  type TrackAdvice,
  type TrackCheck,
  type TrackWeight,
} from '@scale/shared'
import type { TFunction } from 'i18next'
import { useDailyKcal } from '../lib/foodLog'
import { addDays, formatDay, thisYear, todayLocal } from '../lib/logTime'
import { goalStart, planOn, saveTrackFrom, usePlans, type Plan } from '../lib/plans'
import { useConsentedSave } from '../lib/useConsentedSave'
import { useWeights } from '../lib/weights'
import { Button } from './Buttons'
import CenteredModal from './CenteredModal'
import ConsentDialog from './ConsentDialog'
import Section from './Section'
import TrackChart, { CHART_DAYS } from './TrackChart'
import { PlannedForm, TryGoalForm } from './TrackDialogs'

/** Each answer, with its own text: `track.onTrack.verdicts.<key>`. */
type AnswerKey =
  | 'break'
  | 'waitingEarly'
  | 'waitingFew'
  | 'waitingStale'
  | 'waitingFirstLook'
  | 'firstLookReacting'
  | 'firstLookNotYet'
  | 'onTrack'
  | 'close'
  | 'unsureSlower'
  | 'unsureFaster'
  | 'unsureUp'
  | 'unsureDown'
  | 'slow'
  | 'faster'
  | 'drift'
  | 'unhealthyLosing'
  | 'unhealthyGaining'
  | 'tooLight'

function answerKey(check: TrackCheck): AnswerKey {
  if (check.status === 'break') return 'break'
  if (check.status === 'waiting') {
    return ({ early: 'waitingEarly', few: 'waitingFew', stale: 'waitingStale', firstLook: 'waitingFirstLook' } as const)[check.waiting.reason]
  }
  if (check.status === 'firstLook') return check.reacting ? 'firstLookReacting' : 'firstLookNotYet'
  const { verdict, gap, aim, pace } = check
  if (verdict === 'unsure') {
    // "Slower than planned" means nothing when the plan is to keep the weight: say which way.
    if (Math.abs(aim) < KEEP_PACE) return gap > 0 ? 'unsureUp' : 'unsureDown'
    return Math.sign(gap) === Math.sign(aim) ? 'unsureFaster' : 'unsureSlower'
  }
  if (verdict === 'unhealthy') return pace < 0 ? 'unhealthyLosing' : 'unhealthyGaining'
  return verdict
}

type Tone = 'accent' | 'quiet' | 'warm' | 'alert'

/** The icon carries the tone too: never color alone. Whole class names, for Tailwind to find. */
const TONES: Record<Tone, string> = {
  accent: 'bg-accent-soft text-accent',
  quiet: 'bg-line/60 text-ink-2',
  warm: 'bg-warm/15 text-warm',
  alert: 'bg-alert-soft text-alert',
}

function lookOf(key: AnswerKey, check: TrackCheck): { icon: LucideIcon; tone: Tone } {
  const trend = check.status === 'verdict' && check.pace < 0 ? TrendingDown : TrendingUp
  switch (key) {
    case 'onTrack':
      return { icon: Check, tone: 'accent' }
    case 'close':
      return { icon: CircleDot, tone: 'accent' }
    case 'unsureSlower':
    case 'unsureFaster':
    case 'unsureUp':
    case 'unsureDown':
      return { icon: CircleQuestionMark, tone: 'quiet' }
    case 'waitingEarly':
    case 'waitingFew':
      return { icon: Hourglass, tone: 'quiet' }
    case 'waitingFirstLook':
    case 'firstLookNotYet':
      return { icon: Hourglass, tone: 'quiet' }
    case 'firstLookReacting':
      return { icon: Sprout, tone: 'accent' }
    case 'waitingStale':
      return { icon: Scale, tone: 'quiet' }
    case 'break':
      return { icon: TreePalm, tone: 'quiet' }
    case 'slow':
    case 'faster':
    case 'drift':
      return { icon: trend, tone: 'warm' }
    case 'unhealthyLosing':
    case 'unhealthyGaining':
    case 'tooLight':
      return { icon: TriangleAlert, tone: 'alert' }
  }
}

function bodyOf(t: TFunction, key: AnswerKey, check: TrackCheck, locale: string): string {
  if (check.status === 'break') return t('track.onTrack.verdicts.break.body', { date: formatDay(check.until, locale) })
  if (check.status === 'waiting') {
    const { waiting } = check
    if (waiting.reason === 'early') return t('track.onTrack.verdicts.waitingEarly.body', { count: waiting.days })
    if (waiting.reason === 'few') return t('track.onTrack.verdicts.waitingFew.body', { count: waiting.missing })
    if (waiting.reason === 'firstLook') return t('track.onTrack.verdicts.waitingFirstLook.body', { count: waiting.days })
    return t('track.onTrack.verdicts.waitingStale.body')
  }
  if (check.status === 'firstLook') {
    const count = check.fullIn
    return check.reacting ? t('track.onTrack.verdicts.firstLookReacting.body', { count }) : t('track.onTrack.verdicts.firstLookNotYet.body', { count })
  }
  return t(`track.onTrack.verdicts.${key as Exclude<AnswerKey, 'break' | 'waitingEarly' | 'waitingFew' | 'waitingFirstLook' | 'firstLookReacting' | 'firstLookNotYet'>}.body`)
}

/**
 * What to do, about daily life rather than calories: moving, filling meals, rest. `Above`: the
 * weight is higher than planned (losing slower, gaining faster); `Below`: lower.
 */
function adviceText(t: TFunction, advice: TrackAdvice['advice'], check: TrackCheck): string {
  const above = check.status === 'verdict' && check.gap > 0
  switch (advice) {
    case 'goalTooFast':
      return above ? t('track.onTrack.advice.goalTooFastAbove') : t('track.onTrack.advice.goalTooFastBelow')
    case 'followGoal':
      return above ? t('track.onTrack.advice.followGoalAbove') : t('track.onTrack.advice.followGoalBelow')
    case 'newGoal':
      return above ? t('track.onTrack.advice.newGoalAbove') : t('track.onTrack.advice.newGoalBelow')
    case 'unknown':
      return above ? t('track.onTrack.advice.unknownAbove') : t('track.onTrack.advice.unknownBelow')
    case 'checkLog':
      return t('track.onTrack.advice.checkLog')
  }
}

/** Weights in the plan's unit, to one decimal; `signed` for a change: "−0.3 kg", "+0.2 kg". */
function useWeightFormat(imperial: boolean) {
  const { t, i18n } = useTranslation()
  const locale = i18n.resolvedLanguage ?? 'en'
  const number = useMemo(() => new Intl.NumberFormat(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 }), [locale])
  return (kg: number, signed = false) => {
    const value = Math.round((imperial ? kgToLb(kg) : kg) * 10) / 10
    const unit = imperial ? t('quizzes.units.lb') : t('quizzes.units.kg')
    // From the rounded value: never "−0.0".
    const sign = !signed || value === 0 ? '' : value < 0 ? '−' : '+'
    return `${sign}${number.format(signed ? Math.abs(value) : value)} ${unit}`
  }
}

function Figures({ plan, check, eaten }: { plan: Plan; check: Exclude<TrackCheck, { status: 'break' }>; eaten: Eaten | null }) {
  const { t } = useTranslation()
  const imperial = plan.data.unit === 'imperial'
  const weight = useWeightFormat(imperial)
  const { thisWeek, lastWeek } = check.weekly
  const kgPerWeek = (pct: number) => (pct / 100) * plan.data.weightKg
  const perWeek = (pct: number) => t('track.onTrack.figures.perWeek', { value: weight(kgPerWeek(pct), true) })

  const rows: [string, string, string?][] = [
    [
      t('track.onTrack.figures.thisWeek'),
      thisWeek === null ? t('track.onTrack.figures.fewWeighIns') : weight(thisWeek),
      thisWeek !== null && lastWeek !== null ? t('track.onTrack.figures.fromLastWeek', { value: weight(thisWeek - lastWeek, true) }) : undefined,
    ],
    [t('track.onTrack.figures.pace'), check.status === 'verdict' ? perWeek(check.pace) : t('track.onTrack.figures.notYet')],
    [
      t('track.onTrack.figures.planned'),
      perWeek(plan.result.ratePct),
      check.aimOutOfRange ? t('track.onTrack.figures.healthyLimit', { value: perWeek(check.aim) }) : undefined,
    ],
    [t('track.onTrack.figures.goal'), t('track.onTrack.figures.kcal', { value: plan.result.kcal })],
  ]
  rows.push([
    t('track.onTrack.figures.eaten'),
    eaten ? t('track.onTrack.figures.kcal', { value: Math.round(eaten.kcal / 10) * 10 }) : t('track.onTrack.figures.notEnoughLogged'),
  ])

  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
      {rows.map(([label, value, note]) => (
        <div key={label} className="contents">
          <dt className="text-ink-2">{label}</dt>
          <dd className="text-right tabular-nums">
            {value}
            {note && <span className="block text-xs text-ink-2">{note}</span>}
          </dd>
        </div>
      ))}
    </dl>
  )
}

/**
 * The figures, folded by default: the card is there to help, not to watch every gram. Like the
 * plan card's details: a button that unfolds them.
 */
function Numbers({ children }: { children: ReactNode }) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const id = useId()
  return (
    <div className="flex flex-col gap-3">
      <AriaButton
        aria-expanded={open}
        aria-controls={id}
        onPress={() => setOpen(!open)}
        className="-mx-1 flex cursor-pointer items-center justify-between rounded-sm px-1 text-sm text-ink-2 outline-none data-[focus-visible]:outline-2 data-[focus-visible]:outline-accent"
      >
        {t('track.onTrack.numbers')}
        <ChevronDown aria-hidden className={`size-5 shrink-0 transition duration-150 ${open ? 'rotate-180' : ''}`} />
      </AriaButton>
      <div id={id} hidden={!open} className="flex flex-col gap-2">
        {children}
      </div>
    </div>
  )
}

/** On a break: when the checks start again, and a way to end it now. */
function BackOnPlan({ plan }: { plan: Plan }) {
  const { t } = useTranslation()
  const { run, busy, failed, consent } = useConsentedSave('the end of the break')
  return (
    <div className="flex flex-col gap-2">
      <Button variant="secondary" className="self-start py-2!" isDisabled={busy} onPress={() => void run(() => saveTrackFrom(plan, todayLocal()))}>
        {t('track.onTrack.backOnPlan')}
      </Button>
      {failed && (
        <p role="alert" className="rounded-xl bg-alert-soft px-3 py-2 text-sm text-alert">
          {t('track.onTrack.backFailed')}
        </p>
      )}
      <ConsentDialog {...consent} />
    </div>
  )
}

type CardProps = { plan: Plan; goalStart: string; previous: PreviousGoal | null; weights: readonly TrackWeight[]; today: string }

function OnTrackCard({ plan, goalStart, previous, weights, today }: CardProps) {
  const { t, i18n } = useTranslation()
  const locale = i18n.resolvedLanguage ?? 'en'
  const [dialog, setDialog] = useState<'try' | 'planned' | null>(null)
  const closeDialog = () => setDialog(null)
  const onOpenChange = (open: boolean) => !open && closeDialog()

  // The Food Log of the last 4 weeks (the average eaten), and of the previous goal's last weeks
  // (was it followed?), in one read. Today left out: it isn't over.
  const yesterday = addDays(today, -1)
  const windowStart = addDays(today, -(WINDOW_DAYS - 1))
  const previousFrom = previous ? followedFrom(previous) : windowStart
  const daily = useDailyKcal(previousFrom < windowStart ? previousFrom : windowStart, yesterday)
  const dailyKcal = daily.status === 'ready' ? daily.kcal : null
  const followedKcal = previous && followedGoal(dailyKcal, previous) ? previous.kcal : null

  const check = useMemo(
    () => checkTrack({ plan, goalStart, followedPrevious: followedKcal === null ? null : { kcal: followedKcal }, weights, today }),
    [plan, goalStart, followedKcal, weights, today],
  )
  // A failed read leaves the average unknown: the rest of the card still works.
  const eaten = check.status === 'break' ? null : averageEaten(dailyKcal, check.from, today, plan.result.kcal)
  const advice = adviseTrack(plan, check, eaten, thisYear())

  // Whether the previous goal was followed changes the answer: nothing until the Food Log is read (a few ms).
  if (daily.status === 'loading') return null
  const key = answerKey(check)
  const { icon: Icon, tone } = lookOf(key, check)
  const blocks = [
    <div key="answer" className="flex items-start gap-3">
      <span className={`flex size-10 shrink-0 items-center justify-center rounded-full ${TONES[tone]}`}>
        <Icon className="size-5" aria-hidden />
      </span>
      <div className="flex flex-col gap-1">
        {/* In ink, not in the tone: `warm` is too light to read on paper. */}
        <h3 className="font-display text-2xl font-semibold tracking-[-0.03em]">{t(`track.onTrack.verdicts.${key}.title`)}</h3>
        <p className="text-sm">{bodyOf(t, key, check, locale)}</p>
      </div>
    </div>,
  ]

  if (check.status === 'break') {
    blocks.push(<BackOnPlan key="back" plan={plan} />)
  } else {
    // What to do comes first, right under the answer; the numbers last, folded.
    const planned = canBePlanned(check)
    blocks.push(
      <div key="advice" className="flex flex-col gap-3">
        {advice && <p className="text-sm">{adviceText(t, advice.advice, check)}</p>}
        <Link
          to="/tips"
          state={{ fromApp: true }}
          className="flex items-center gap-1.5 self-start rounded-sm text-sm font-semibold text-accent outline-none hover:underline focus-visible:outline-2 focus-visible:outline-accent"
        >
          <LifeBuoy className="size-4" aria-hidden />
          {t('track.onTrack.tips')}
        </Link>
        {/* A new goal is the second idea, after everyday changes: a quiet button. */}
        {(advice?.suggestion || planned) && (
          <div className="flex flex-wrap gap-2">
            {advice?.suggestion && (
              <Button variant="secondary" className="py-2!" onPress={() => setDialog('try')}>
                {t('track.onTrack.try')}
              </Button>
            )}
            {planned && (
              <Button variant="secondary" className="py-2!" onPress={() => setDialog('planned')}>
                {t('track.onTrack.planned')}
              </Button>
            )}
          </div>
        )}
      </div>,
    )
    const chartFrom = addDays(today, -(CHART_DAYS - 1))
    if (weights.some(({ date }) => date >= chartFrom && date <= today)) {
      blocks.push(
        <TrackChart
          key="chart"
          weights={weights}
          today={today}
          planned={check.weighIns.length > 0 ? { from: check.from, kgPerWeek: (check.aim / 100) * plan.data.weightKg } : null}
          imperial={plan.data.unit === 'imperial'}
        />,
      )
    }
    blocks.push(
      <Numbers key="numbers">
        <Figures plan={plan} check={check} eaten={eaten} />
        {check.status === 'verdict' && <p className="text-xs text-ink-2">{t('track.onTrack.basedOn', { count: daysBetween(check.from, today) + 1 })}</p>}
      </Numbers>,
    )
  }

  return (
    <>
      {blocks}
      <CenteredModal isOpen={dialog === 'try' && !!advice?.suggestion} onOpenChange={onOpenChange}>
        <Dialog className="outline-none">{advice?.suggestion && <TryGoalForm plan={plan} suggestion={advice.suggestion} close={closeDialog} />}</Dialog>
      </CenteredModal>
      <CenteredModal isOpen={dialog === 'planned'} onOpenChange={onOpenChange}>
        <Dialog className="outline-none">
          <PlannedForm plan={plan} close={closeDialog} />
        </Dialog>
      </CenteredModal>
    </>
  )
}

/**
 * "How you're doing", on Track under the plan: the pace of the weigh-ins against the plan's, and what to do
 * about a difference. Hidden without a plan; nothing while the plans and weights are read.
 */
export default function OnTrack() {
  const { t } = useTranslation()
  const plans = usePlans()
  const weights = useWeights()
  // A failed read of the plans is said by the plan section below.
  if (plans.status !== 'ready' || weights.status === 'loading') return null
  const today = todayLocal()
  const plan = planOn(plans.plans, today)
  const start = goalStart(plans.plans, today)
  if (!plan || !start) return null
  const previous = previousGoalOf(plans.plans, start)

  return (
    <Section title={t('track.onTrack.heading')}>
      {weights.status === 'error' ? (
        <p role="alert" className="text-sm text-alert">
          {t('track.readFailed')}
        </p>
      ) : (
        <OnTrackCard plan={plan} goalStart={start} previous={previous} weights={weights.weights} today={today} />
      )}
    </Section>
  )
}
