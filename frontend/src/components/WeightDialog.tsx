import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Dialog, Heading } from 'react-aria-components'
import { localDate } from '@scale/shared'
import { todayLocal } from '../lib/logTime'
import { parseDecimal } from '../lib/parseDecimal'
import { deleteWeight, logWeight, weightHint } from '../lib/weights'
import { Button } from './Buttons'
import CenteredModal from './CenteredModal'
import Dot from './Dot'
import TextInput from './TextInput'

/** Up to 3 digits, then up to 2 decimals. A comma too: some keyboards only have that. */
const WEIGHT_PATTERN = /^\d{0,3}([.,]\d{0,2})?$/
const MAX_KG = 500

function WeightForm({ initialDate, close }: { initialDate: string; close: () => void }) {
  const { t } = useTranslation()
  const [date, setDate] = useState(initialDate)
  const [text, setText] = useState('')
  /** Typed by the user: a day's weight read from disk no longer replaces it. A ref: typing must not read the day again. */
  const edited = useRef(false)
  /** The weight already logged on `date`: the dialog then edits it, and can delete it. */
  const [logged, setLogged] = useState<number | null>(null)
  const [previous, setPrevious] = useState<number | null>(null)
  const [saving, setSaving] = useState(false)
  const [failed, setFailed] = useState<'save' | 'delete' | null>(null)

  // The day's weight if there is one (logging replaces it), else the last one as a hint.
  useEffect(() => {
    let current = true
    weightHint(date)
      .then(({ logged, previous }) => {
        if (!current) return
        setLogged(logged)
        setPrevious(previous)
        if (!edited.current) setText(logged === null ? '' : String(logged))
      })
      .catch((error: unknown) => console.warn('[weights] could not read the day', error))
    return () => {
      current = false
    }
  }, [date])

  const weightKg = parseDecimal(text)
  const valid = weightKg !== null && weightKg > 0 && weightKg <= MAX_KG

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!valid || saving) return
    setSaving(true)
    setFailed(null)
    try {
      await logWeight(date, weightKg)
      close()
    } catch (error) {
      console.warn('[weights] could not save', error)
      setFailed('save')
      setSaving(false)
    }
  }

  async function remove() {
    if (saving) return
    setSaving(true)
    setFailed(null)
    try {
      await deleteWeight(date)
      close()
    } catch (error) {
      console.warn('[weights] could not delete', error)
      setFailed('delete')
      setSaving(false)
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <Heading slot="title" className="font-display text-2xl font-semibold tracking-[-0.03em]">
        {logged === null ? t('weight.title') : t('weight.editTitle')}
        <Dot />
      </Heading>
      <label className="flex flex-col gap-1 text-sm text-ink-2">
        {t('weight.date')}
        <TextInput
          type="date"
          value={date}
          max={todayLocal()}
          // Empty when the picker is cleared (iOS has a "Reset" button): keep the last day.
          onChange={(e) => localDate.safeParse(e.target.value).success && setDate(e.target.value)}
        />
      </label>
      <label className="flex flex-col gap-1 text-sm text-ink-2">
        {t('weight.weight')}
        <span className="relative">
          <TextInput
            className="pr-10! text-ink"
            inputMode="decimal"
            enterKeyHint="done"
            autoComplete="off"
            autoFocus
            placeholder={previous === null ? '0' : String(previous)}
            value={text}
            onChange={(e) => {
              if (!WEIGHT_PATTERN.test(e.target.value)) return
              setText(e.target.value)
              edited.current = true
            }}
          />
          <span aria-hidden className="pointer-events-none absolute inset-y-0 right-3 flex items-center">
            {t('weight.kg')}
          </span>
        </span>
      </label>
      {failed && (
        <p role="alert" className="rounded-xl bg-alert-soft px-3 py-2 text-sm text-alert">
          {failed === 'save' ? t('weight.saveFailed') : t('weight.deleteFailed')}
        </p>
      )}
      <div className="flex gap-3">
        <Button variant="secondary" className="flex-1 py-2!" onPress={close}>
          {t('weight.cancel')}
        </Button>
        <Button type="submit" className="flex-1" isDisabled={!valid || saving}>
          {logged === null ? t('weight.add') : t('weight.save')}
        </Button>
      </div>
      {logged !== null && (
        <Button
          variant="link"
          className="self-center text-sm text-alert!"
          isDisabled={saving}
          onPress={() => void remove()}
        >
          {t('weight.delete')}
        </Button>
      )}
    </form>
  )
}

type WeightDialogProps = {
  /** The day it opens on, today by default. The user can still pick another one in it. */
  date?: string
  /** Leave both out inside a DialogTrigger, which opens and closes it. */
  isOpen?: boolean
  onOpenChange?: (isOpen: boolean) => void
}

/**
 * The weight of a day, in a dialog in the middle of the screen: logs it, or edits or
 * deletes the one already logged that day. Goes inside a DialogTrigger, after the button
 * that opens it, or is opened with `isOpen`. Closes on Cancel, Escape or a tap outside.
 */
export default function WeightDialog({ date, isOpen, onOpenChange }: WeightDialogProps) {
  return (
    <CenteredModal isOpen={isOpen} onOpenChange={onOpenChange}>
      <Dialog className="outline-none">
        {({ close }) => <WeightForm initialDate={date ?? todayLocal()} close={close} />}
      </Dialog>
    </CenteredModal>
  )
}
