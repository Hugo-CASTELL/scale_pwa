import { useSearchParams } from 'react-router'
import { useTranslation } from 'react-i18next'
import { localDate } from '@scale/shared'
import { formatDay, formatShortDay, relativeDay, todayLocal } from './logTime'

/** The day shown by the Food Log: `?date=2026-12-23` in the URL, today when there is none. */
export function useLogDate(): string {
  const [searchParams] = useSearchParams()
  return localDate.safeParse(searchParams.get('date')).data ?? todayLocal()
}

/** "Today", "Yesterday", "Tomorrow", else the date: "Wed, Dec 23" (short) or "Wednesday, December 23". */
export function useDayName(date: string, length: 'short' | 'long'): string {
  const { t, i18n } = useTranslation()
  const relative = relativeDay(date)
  if (relative) return t(`day.${relative}`)
  const locale = i18n.resolvedLanguage ?? 'en'
  return length === 'short' ? formatShortDay(date, locale) : formatDay(date, locale)
}
