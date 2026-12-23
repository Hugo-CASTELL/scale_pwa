import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Dialog, Heading, Modal, ModalOverlay } from 'react-aria-components'
import { localDate } from '@scale/shared'
import { todayLocal } from '../lib/logTime'
import { parseDecimal } from '../lib/parseDecimal'
import { logWeight, weightHint } from '../lib/weights'
import { Button } from './Buttons'
import TextInput from './TextInput'

/** Up to 3 digits, then up to 2 decimals. A comma too: some keyboards only have that. */
const WEIGHT_PATTERN = /^\d{0,3}([.,]\d{0,2})?$/
const MAX_KG = 500

function WeightForm({ close }: { close: () => void }) {
  const { t } = useTranslation()
  const [date, setDate] = useState(todayLocal)
  const [text, setText] = useState('')
  /** Typed by the user: a day's weight read from disk no longer replaces it. A ref: typing must not read the day again. */
  const edited = useRef(false)
  const [previous, setPrevious] = useState<number | null>(null)
  const [saving, setSaving] = useState(false)
  const [failed, setFailed] = useState(false)

  // The day's weight if there is one (logging replaces it), else the last one as a hint.
  useEffect(() => {
    let current = true
    weightHint(date)
      .then(({ logged, previous }) => {
        if (!current) return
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
    setFailed(false)
    try {
      await logWeight(date, weightKg)
      close()
    } catch (error) {
      console.warn('[weights] could not save', error)
      setFailed(true)
      setSaving(false)
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <Heading slot="title" className="font-display text-xl font-bold">
        {t('weight.title')}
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
        <p role="alert" className="rounded-lg bg-alert-soft px-3 py-2 text-sm text-alert">
          {t('weight.saveFailed')}
        </p>
      )}
      <div className="flex gap-3">
        <Button variant="secondary" className="flex-1 py-2!" onPress={close}>
          {t('weight.cancel')}
        </Button>
        <Button type="submit" className="flex-1" isDisabled={!valid || saving}>
          {t('weight.add')}
        </Button>
      </div>
    </form>
  )
}

/**
 * The weight of a day, in a dialog in the middle of the screen. Goes inside a
 * DialogTrigger, after the button that opens it. Closes on Cancel, Escape or a tap outside.
 */
export default function WeightDialog() {
  return (
    <ModalOverlay
      isDismissable
      className={[
        'fixed inset-0 z-20 flex items-center justify-center bg-ink/40 px-page',
        'transition-opacity duration-150 data-[entering]:opacity-0 data-[exiting]:opacity-0',
      ].join(' ')}
    >
      <Modal
        className={[
          'w-full max-w-xs rounded-2xl border border-line bg-paper p-6 shadow-xl',
          'transition duration-150 data-[entering]:scale-95 data-[exiting]:scale-95',
        ].join(' ')}
      >
        <Dialog className="outline-none">{({ close }) => <WeightForm close={close} />}</Dialog>
      </Modal>
    </ModalOverlay>
  )
}
