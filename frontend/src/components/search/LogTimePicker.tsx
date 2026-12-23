import { useState } from 'react'
import { ChevronDown, Clock } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { localDate, localTime } from '@scale/shared'
import { formatShortDay, relativeDay } from '../../lib/logTime'
import { Button } from '../Buttons'
import TextInput from '../TextInput'

type LogTimePickerProps = {
  /** "2026-12-23" */
  date: string
  /** "13:40" */
  time: string
  onChange: (date: string, time: string) => void
}

/**
 * When the foods will be logged: "Today · 13:40". Pressing it shows the browser's own
 * date and time inputs, which open the phone's native pickers.
 */
export default function LogTimePicker({ date, time, onChange }: LogTimePickerProps) {
  const { t, i18n } = useTranslation()
  const [open, setOpen] = useState(false)

  const relative = relativeDay(date)
  const day = relative ? t(`day.${relative}`) : formatShortDay(date, i18n.resolvedLanguage ?? 'en')

  return (
    <div className="flex flex-col items-center gap-2">
      <Button
        variant="secondary"
        aria-expanded={open}
        onPress={() => setOpen((open) => !open)}
        className="flex items-center gap-1.5 rounded-full! text-sm"
      >
        <Clock aria-hidden className="size-4" />
        <span className="sr-only">{t('search.logTime.label')} </span>
        {day} · {time}
        <ChevronDown aria-hidden className={`size-4 transition-transform ${open ? 'rotate-180' : ''}`} />
      </Button>
      {open && (
        <div className="flex w-full gap-2">
          <label className="flex min-w-0 flex-1 flex-col gap-1 text-sm text-ink-2">
            {t('search.logTime.date')}
            <TextInput
              type="date"
              value={date}
              // Empty when the picker is cleared (iOS has a "Reset" button): keep the last day.
              onChange={(e) => localDate.safeParse(e.target.value).success && onChange(e.target.value, time)}
            />
          </label>
          <label className="flex min-w-0 flex-1 flex-col gap-1 text-sm text-ink-2">
            {t('search.logTime.time')}
            <TextInput
              type="time"
              value={time}
              onChange={(e) => localTime.safeParse(e.target.value).success && onChange(date, e.target.value)}
            />
          </label>
        </div>
      )}
    </div>
  )
}
