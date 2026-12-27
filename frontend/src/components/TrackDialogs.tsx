import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Heading } from 'react-aria-components'
import { localDate, type TrackPlan } from '@scale/shared'
import { addDays, todayLocal } from '../lib/logTime'
import { savePlan, saveTrackFrom, type Plan } from '../lib/plans'
import { useConsentedSave } from '../lib/useConsentedSave'
import { Button } from './Buttons'
import ConsentDialog from './ConsentDialog'
import TextInput from './TextInput'

/** The longest planned break, in days from today: past that, it's a new goal, not a break. */
const MAX_BREAK_DAYS = 56

const title = 'font-display text-2xl font-semibold tracking-[-0.03em]'

function Failed({ children }: { children: string }) {
  return (
    <p role="alert" className="rounded-xl bg-alert-soft px-3 py-2 text-sm text-alert">
      {children}
    </p>
  )
}

/** The goal the weigh-ins call for, old against new. Nothing changes until "Use". */
export function TryGoalForm({ plan, suggestion, close }: { plan: Plan; suggestion: TrackPlan; close: () => void }) {
  const { t } = useTranslation()
  const { run, busy, failed, consent } = useConsentedSave('the new goal')
  const { result } = suggestion
  const save = () =>
    run(async () => {
      // Saved like a quiz: recomputed from today, the same as shown (same data, same year).
      await savePlan(suggestion.data)
      close()
    })

  return (
    <div className="flex flex-col gap-4">
      <Heading slot="title" className={title}>
        {t('track.onTrack.tryDialog.title')}
      </Heading>
      <p className="text-sm">{t('track.onTrack.tryDialog.body', { from: plan.result.kcal, to: result.kcal })}</p>
      {suggestion.data.maintenanceShift !== plan.data.maintenanceShift && (
        <p className="text-sm text-ink-2">{t('track.onTrack.tryDialog.maintenance', { kcal: result.maintenance })}</p>
      )}
      {result.macros && <p className="text-sm text-ink-2">{t('track.onTrack.tryDialog.macros', result.macros)}</p>}
      {failed && <Failed>{t('track.onTrack.tryDialog.failed')}</Failed>}
      <div className="flex gap-3">
        <Button variant="secondary" className="flex-1 py-2!" onPress={close} autoFocus>
          {t('track.onTrack.tryDialog.cancel')}
        </Button>
        <Button className="flex-1" isDisabled={busy} onPress={() => void save()}>
          {t('track.onTrack.tryDialog.confirm', { kcal: result.kcal })}
        </Button>
      </div>
      <ConsentDialog {...consent} />
    </div>
  )
}

/**
 * A holiday or a diet break: over (counted again from today), or going on until a day (counted
 * from the day after). The goal stays: only `trackFrom` changes.
 */
export function PlannedForm({ plan, close }: { plan: Plan; close: () => void }) {
  const { t } = useTranslation()
  const { run, busy, failed, consent } = useConsentedSave('the break')
  const today = todayLocal()
  const lastAllowed = addDays(today, MAX_BREAK_DAYS - 1)
  const [until, setUntil] = useState<string | null>(null)
  const validUntil = until !== null && until >= today && until <= lastAllowed

  const saveFrom = (trackFrom: string) =>
    run(async () => {
      await saveTrackFrom(plan, trackFrom)
      close()
    })

  function submit(e: FormEvent) {
    e.preventDefault()
    if (validUntil && !busy) void saveFrom(addDays(until, 1))
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <Heading slot="title" className={title}>
        {t('track.onTrack.plannedDialog.title')}
      </Heading>
      <p className="text-sm">{t('track.onTrack.plannedDialog.body')}</p>
      <div className="flex flex-col gap-1">
        <Button isDisabled={busy} onPress={() => void saveFrom(today)}>
          {t('track.onTrack.plannedDialog.over')}
        </Button>
        <p className="text-center text-xs text-ink-2">{t('track.onTrack.plannedDialog.overHint')}</p>
      </div>
      {until === null ? (
        <Button variant="secondary" className="py-2!" onPress={() => setUntil(addDays(today, 7))}>
          {t('track.onTrack.plannedDialog.until')}
        </Button>
      ) : (
        <div className="flex flex-col gap-2">
          <label className="flex flex-col gap-1 text-sm text-ink-2">
            {t('track.onTrack.plannedDialog.untilLabel')}
            <TextInput
              type="date"
              value={until}
              min={today}
              max={lastAllowed}
              autoFocus
              // Empty when the picker is cleared (iOS has a "Reset" button): keep the last day.
              onChange={(e) => localDate.safeParse(e.target.value).success && setUntil(e.target.value)}
            />
          </label>
          <p className="text-xs text-ink-2">{t('track.onTrack.plannedDialog.untilHint')}</p>
        </div>
      )}
      {failed && <Failed>{t('track.onTrack.plannedDialog.failed')}</Failed>}
      <div className="flex gap-3">
        <Button variant="secondary" className="flex-1 py-2!" onPress={close}>
          {t('track.onTrack.plannedDialog.cancel')}
        </Button>
        {until !== null && (
          <Button type="submit" className="flex-1" isDisabled={!validUntil || busy}>
            {t('track.onTrack.plannedDialog.saveUntil')}
          </Button>
        )}
      </div>
      <ConsentDialog {...consent} />
    </form>
  )
}
