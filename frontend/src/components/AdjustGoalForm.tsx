import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Heading } from 'react-aria-components'
import { kcalFromGrams, MIN_KCAL, planManual, splitMacros, type MacroSplit, type PlanManual } from '@scale/shared'
import { hasCurrentConsent, useMe } from '../lib/auth'
import { savePlan, type Plan } from '../lib/plans'
import AmountField from './AmountField'
import { Button } from './Buttons'
import ConsentDialog from './ConsentDialog'

const MACROS = ['protein', 'carbs', 'fat'] as const
type GramsText = Record<keyof MacroSplit, string>

/** A whole number typed in a field: empty is 0, as in Quick add. */
const toInt = (text: string): number => (text.trim() === '' ? 0 : Number(text))

const gramsText = (macros: MacroSplit | null): GramsText =>
  macros ? { protein: String(macros.protein), fat: String(macros.fat), carbs: String(macros.carbs) } : { protein: '', fat: '', carbs: '' }

/**
 * The daily goal set by hand: the calories, which the macro rules split, or the macros in grams,
 * which give the calories. Saved as a plan from today, like a quiz: past days keep their goal.
 */
export default function AdjustGoalForm({ plan, close }: { plan: Plan; close: () => void }) {
  const { t } = useTranslation()
  const me = useMe()
  const { data, result } = plan
  // The field typed last decides: the calories, or the macros.
  const [by, setBy] = useState<PlanManual['by']>(data.manual?.by ?? 'kcal')
  const [kcalText, setKcalText] = useState(String(result.kcal))
  const [grams, setGrams] = useState<GramsText>(() => gramsText(result.macros))
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  /** What to save once the consent is given: a goal set by hand, or null to go back to the computed one. */
  const [pending, setPending] = useState<PlanManual | null | undefined>(undefined)

  const kcalTyped = toInt(kcalText)
  // By the calories, the macros follow them by the plan's rules (none without rules).
  const shownGrams: GramsText =
    by === 'kcal' ? gramsText(data.macros && kcalTyped > 0 ? splitMacros(kcalTyped, data.weightKg, data.macros).macros : null) : grams
  const typedGrams: MacroSplit = { protein: toInt(grams.protein), fat: toInt(grams.fat), carbs: toInt(grams.carbs) }
  const kcal = by === 'kcal' ? kcalTyped : kcalFromGrams(typedGrams)

  const parsed = planManual.safeParse(by === 'kcal' ? { by, kcal } : { by, ...typedGrams })
  const manual = parsed.success ? parsed.data : null
  const belowFloor = manual !== null && kcal < MIN_KCAL[data.sex]

  async function save(next: PlanManual | null, consented = false) {
    // A plan is data the consent of version 1 didn't name: ask first.
    if (!consented && !hasCurrentConsent(me)) {
      setPending(next)
      return
    }
    setBusy(true)
    setFailed(false)
    try {
      await savePlan({ ...data, manual: next })
      close()
    } catch (error) {
      console.warn('[track] could not adjust the goal', error)
      setFailed(true)
      setBusy(false)
    }
  }

  function submit(e: FormEvent) {
    e.preventDefault()
    if (manual && !busy) void save(manual)
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <Heading slot="title" className="font-display text-2xl font-semibold tracking-[-0.03em]">
        {t('track.adjustDialog.title')}
      </Heading>
      <AmountField
        label={t('track.adjustDialog.kcal')}
        unit={t('search.kcalUnit')}
        integer
        value={by === 'kcal' ? kcalText : String(kcal)}
        onChange={(value) => {
          setKcalText(value)
          setBy('kcal')
        }}
      />
      <p className="text-xs text-ink-2">
        {by === 'macros'
          ? t('track.adjustDialog.fromMacros')
          : data.macros
            ? t('track.adjustDialog.byRules')
            : t('track.adjustDialog.orMacros')}
      </p>
      <div className="flex gap-2">
        {MACROS.map((key) => (
          <AmountField
            key={key}
            label={t(`track.adjustDialog.${key}`)}
            unit={t('search.g')}
            integer
            value={shownGrams[key]}
            onChange={(value) => {
              // From what is shown: the other macros keep the values they had.
              setGrams({ ...shownGrams, [key]: value })
              setBy('macros')
            }}
          />
        ))}
      </div>
      {!manual && kcal > 0 && <p className="text-xs text-alert">{t('track.adjustDialog.outOfRange')}</p>}
      {belowFloor && <p className="rounded-xl bg-accent-soft p-3 text-sm">{t('track.adjustDialog.belowFloor', { kcal: MIN_KCAL[data.sex] })}</p>}
      {failed && (
        <p role="alert" className="rounded-xl bg-alert-soft px-3 py-2 text-sm text-alert">
          {t('track.adjustDialog.failed')}
        </p>
      )}
      <div className="flex gap-3">
        <Button variant="secondary" className="flex-1 py-2!" onPress={close}>
          {t('track.adjustDialog.cancel')}
        </Button>
        <Button type="submit" className="flex-1" isDisabled={!manual || busy}>
          {t('track.adjustDialog.save')}
        </Button>
      </div>
      {data.manual && (
        <Button variant="secondary" className="py-2!" isDisabled={busy} onPress={() => void save(null)}>
          {t('track.adjustDialog.reset', { kcal: result.computedKcal ?? '' })}
        </Button>
      )}
      <ConsentDialog
        isOpen={pending !== undefined}
        onClose={() => setPending(undefined)}
        onAgreed={() => {
          const next = pending
          setPending(undefined)
          if (next !== undefined) void save(next, true)
        }}
      />
    </form>
  )
}
