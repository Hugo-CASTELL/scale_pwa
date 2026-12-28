import { useState } from 'react'
import { CalendarDays, ChevronLeft, ChevronRight, Weight } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button as AriaButton } from 'react-aria-components'
import { localDate } from '@scale/shared'
import { addDays, todayLocal } from '../lib/logTime'
import { useDayName } from '../lib/useLogDate'
import { useWeights } from '../lib/weights'
import { Button, CircleButton } from './Buttons'
import WeightDialog from './WeightDialog'

/**
 * The weight of a day, between arrows that move a day back or forward (never past today):
 * the weight, which opens the dialog to edit it, or a button to log it. Under it, the day's
 * name opens the phone's date picker.
 */
export default function WeighIn() {
  const { t, i18n } = useTranslation()
  const today = todayLocal()
  const [date, setDate] = useState(today)
  const [dialogOpen, setDialogOpen] = useState(false)
  const weights = useWeights()
  const dayName = useDayName(date, 'short')

  // About 365 a year, all in memory already.
  const weight = weights.status === 'ready' ? weights.weights.find((w) => w.date === date) : undefined
  const shown = weight && new Intl.NumberFormat(i18n.resolvedLanguage ?? 'en', { maximumFractionDigits: 2 }).format(weight.weightKg)

  return (
    <div className="flex flex-col items-center gap-1">
      <div className="flex w-full items-center gap-2">
        <CircleButton variant="ghost" size="sm" icon={ChevronLeft} label={t('track.weighIn.previousDay')} onPress={() => setDate(addDays(date, -1))} />
        {/* A fixed height: the row doesn't jump between a day with a weight and one without. */}
        <div className="flex h-10 flex-1 items-center justify-center">
          {weights.status === 'error' ? (
            <p role="alert" className="text-center text-xs text-alert">
              {t('track.weighIn.readFailed')}
            </p>
          ) : shown ? (
            <AriaButton
              aria-label={t('track.weighIn.edit', { weight: shown })}
              onPress={() => setDialogOpen(true)}
              className="flex cursor-pointer items-baseline gap-1 rounded-lg px-2 outline-none transition duration-150 data-[focus-visible]:outline-2 data-[focus-visible]:outline-accent data-[hovered]:bg-line/40 data-[pressed]:scale-98"
            >
              <span className="font-display text-2xl font-semibold tracking-[-0.03em]">{shown}</span>
              <span className="text-sm text-ink-2">{t('weight.kg')}</span>
            </AriaButton>
          ) : (
            // Nothing while the weights are read from disk: a few ms.
            weights.status === 'ready' && (
              <Button onPress={() => setDialogOpen(true)} className="flex items-center gap-1.5 px-4 py-1! text-sm">
                <Weight aria-hidden className="size-4" />
                {t('track.weighIn.log')}
              </Button>
            )
          )}
        </div>
        <CircleButton
          variant="ghost"
          size="sm"
          icon={ChevronRight}
          label={t('track.weighIn.nextDay')}
          isDisabled={date >= today}
          onPress={() => setDate(addDays(date, 1))}
        />
      </div>
      {/* The day's name, under a see-through date input: a tap on it is a tap on the input,
          which opens the phone's own picker (showPicker() for desktop browsers, which only
          open it from their own calendar icon). */}
      <span className="relative flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs text-ink-2 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-accent hover:bg-line/40">
        <CalendarDays aria-hidden className="size-3.5" />
        {dayName}
        <input
          type="date"
          aria-label={t('track.weighIn.pickDay', { day: dayName })}
          value={date}
          max={today}
          onClick={(e) => {
            try {
              e.currentTarget.showPicker()
            } catch {
              // Not supported, or already open: the browser's own behaviour.
            }
          }}
          // Empty when the picker is cleared (iOS has a "Reset" button): keep the day.
          onChange={(e) => localDate.safeParse(e.target.value).success && e.target.value <= today && setDate(e.target.value)}
          className="absolute inset-0 cursor-pointer opacity-0"
        />
      </span>
      <WeightDialog date={date} isOpen={dialogOpen} onOpenChange={setDialogOpen} />
    </div>
  )
}
