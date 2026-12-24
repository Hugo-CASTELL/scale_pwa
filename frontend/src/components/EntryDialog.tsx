import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Dialog, Heading } from 'react-aria-components'
import { localDate, localTime, type FoodLogEntry } from '@scale/shared'
import { deleteEntry, updateEntry } from '../lib/foodLog'
import { scaleFood } from '../lib/openFoodFacts'
import { parseDecimal } from '../lib/parseDecimal'
import { isQuickAdd } from '../lib/quickAdd'
import { Button } from './Buttons'
import CenteredModal from './CenteredModal'
import Dot from './Dot'
import { GRAMS_PATTERN } from './search/FoodEntry'
import FoodInfo from './search/FoodInfo'
import TextInput from './TextInput'

function EntryForm({ entry, close }: { entry: FoodLogEntry; close: () => void }) {
  const { t } = useTranslation()
  // Quick adds are totals, logged as 100 g: only their day and time can change.
  const quick = isQuickAdd(entry)
  const [gramsText, setGramsText] = useState(String(entry.grams))
  const [date, setDate] = useState(entry.date)
  const [time, setTime] = useState(entry.time)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState<'save' | 'delete' | null>(null)

  const grams = quick ? entry.grams : parseDecimal(gramsText)
  const valid = grams !== null && grams > 0
  const changed = grams !== entry.grams || date !== entry.date || time !== entry.time

  async function run(action: () => Promise<void>, failure: 'save' | 'delete') {
    setBusy(true)
    setFailed(null)
    try {
      await action()
      close()
    } catch (error) {
      console.warn(`[foodLog] could not ${failure} the entry`, error)
      setFailed(failure)
      setBusy(false)
    }
  }

  function submit(e: FormEvent) {
    e.preventDefault()
    if (!valid || busy) return
    if (!changed) return close()
    void run(() => updateEntry(entry.id, { grams, date, time }), 'save')
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <Heading slot="title" className="font-display text-2xl font-semibold tracking-[-0.03em]">
        {t('foodLog.edit.title')}
        <Dot />
      </Heading>
      <FoodInfo food={scaleFood(entry, grams ?? 0)} scaled />
      {!quick && (
        <label className="flex flex-col gap-1 text-sm text-ink-2">
          {t('foodLog.edit.grams')}
          <span className="relative">
            <TextInput
              className="pr-10! text-ink"
              inputMode="decimal"
              enterKeyHint="done"
              autoComplete="off"
              value={gramsText}
              onChange={(e) => GRAMS_PATTERN.test(e.target.value) && setGramsText(e.target.value)}
            />
            <span aria-hidden className="pointer-events-none absolute inset-y-0 right-3 flex items-center">
              {t('search.g')}
            </span>
          </span>
        </label>
      )}
      <div className="flex gap-2">
        <label className="flex min-w-0 flex-1 flex-col gap-1 text-sm text-ink-2">
          {t('foodLog.edit.date')}
          <TextInput
            type="date"
            value={date}
            // Empty when the picker is cleared (iOS has a "Reset" button): keep the last day.
            onChange={(e) => localDate.safeParse(e.target.value).success && setDate(e.target.value)}
          />
        </label>
        <label className="flex min-w-0 flex-1 flex-col gap-1 text-sm text-ink-2">
          {t('foodLog.edit.time')}
          <TextInput
            type="time"
            value={time}
            onChange={(e) => localTime.safeParse(e.target.value).success && setTime(e.target.value)}
          />
        </label>
      </div>
      {failed && (
        <p role="alert" className="rounded-xl bg-alert-soft px-3 py-2 text-sm text-alert">
          {t(failed === 'save' ? 'foodLog.edit.saveFailed' : 'foodLog.deleteFailed')}
        </p>
      )}
      <div className="flex gap-3">
        <Button variant="secondary" className="flex-1 py-2!" onPress={close}>
          {t('foodLog.edit.cancel')}
        </Button>
        <Button type="submit" className="flex-1" isDisabled={!valid || busy}>
          {t('foodLog.edit.save')}
        </Button>
      </div>
      <Button
        variant="link"
        className="self-center text-sm text-alert!"
        isDisabled={busy}
        onPress={() => void run(() => deleteEntry(entry.id), 'delete')}
      >
        {t('foodLog.edit.delete')}
      </Button>
    </form>
  )
}

type EntryDialogProps = {
  /** The entry to edit. Kept while closing, so the dialog doesn't empty during its exit animation. */
  entry: FoodLogEntry | null
  isOpen: boolean
  onOpenChange: (isOpen: boolean) => void
}

/** Changes the quantity, day or time of a logged food, or deletes it. Closes on Cancel, Escape or a tap outside. */
export default function EntryDialog({ entry, isOpen, onOpenChange }: EntryDialogProps) {
  return (
    <CenteredModal isOpen={isOpen} onOpenChange={onOpenChange}>
      <Dialog className="outline-none">{({ close }) => entry && <EntryForm entry={entry} close={close} />}</Dialog>
    </CenteredModal>
  )
}
