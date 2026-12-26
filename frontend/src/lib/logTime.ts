// Local dates ("2026-12-23") and times ("13:40") for the food log: the wall clock as the
// user lived it, never UTC. Don't use Date.toISOString() here: it is in UTC, so in the
// evening (west of Greenwich) or after midnight (east of it) it gives the wrong day.

const pad = (n: number) => String(n).padStart(2, '0')

/** The local day of `date`: "2026-12-23". */
export function toLocalDate(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

/** The local year, for ages and birth years. */
export const thisYear = () => new Date().getFullYear()

/** The local time of `date`, to the minute: "13:40". */
export function toLocalTime(date: Date): string {
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`
}

export const todayLocal = () => toLocalDate(new Date())
export const nowLocalTime = () => toLocalTime(new Date())

/** "13:40" -> 13: the timeline row the time belongs to. */
export function hourOf(time: string): number {
  return Number(time.slice(0, 2))
}

/** 13 -> "13:00". */
export function hourLabel(hour: number): string {
  return `${pad(hour)}:00`
}

/** Midnight of a local day, as a Date. Parsed by hand: `new Date('2026-12-23')` is UTC midnight. */
function parseLocalDate(day: string): Date {
  const [year, month, date] = day.split('-').map(Number)
  return new Date(year!, month! - 1, date)
}

/** The day `days` after `day` (before it if negative). Months and leap years handled by Date. */
export function addDays(day: string, days: number): string {
  const date = parseLocalDate(day)
  date.setDate(date.getDate() + days)
  return toLocalDate(date)
}

/** "today", "yesterday" or "tomorrow" if `day` is one of them: the key of its name in `day.*`. */
export function relativeDay(day: string): 'today' | 'yesterday' | 'tomorrow' | null {
  const today = todayLocal()
  if (day === today) return 'today'
  if (day === addDays(today, -1)) return 'yesterday'
  if (day === addDays(today, 1)) return 'tomorrow'
  return null
}

/** "Wed, Dec 23" in the user's language; the year only if it isn't this year. */
export function formatShortDay(day: string, locale: string): string {
  const date = parseLocalDate(day)
  return new Intl.DateTimeFormat(locale, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: date.getFullYear() === new Date().getFullYear() ? undefined : 'numeric',
  }).format(date)
}

/** "Wednesday, December 23" in the user's language; the year only if it isn't this year. */
export function formatDay(day: string, locale: string): string {
  const date = parseLocalDate(day)
  return new Intl.DateTimeFormat(locale, {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: date.getFullYear() === new Date().getFullYear() ? undefined : 'numeric',
  }).format(date)
}
