// The weight trend: what the scale says once the day-to-day noise (water, salt, a late
// meal) is smoothed out. An exponential moving average: each day, the trend moves 10% of
// the way toward the weight of that day. A gap of n days without weighing counts as n
// days of moving toward the next weight, so the trend doesn't lag after a week off.
import type { Weight } from './weights'

/** How far the trend moves toward the day's weight, per day. 10% is the usual choice: smooth, but a real change shows within a week or two. */
const DAILY_SMOOTHING = 0.1

export type TrendPoint = {
  date: string
  /** Days since 1970-01-01: dates on a number line, for the chart's x axis. */
  day: number
  /** What the scale said. */
  weightKg: number
  /** The smoothed weight on that day. */
  trendKg: number
}

/** "2026-12-23" -> days since 1970. In UTC on purpose: every day is 24 h there (no DST). */
export function dayNumber(date: string): number {
  const [year, month, day] = date.split('-').map(Number)
  return Date.UTC(year!, month! - 1, day!) / 86_400_000
}

/** Days since 1970 -> a Date at local midnight, for Intl formatting. */
export function dayToDate(day: number): Date {
  const utc = new Date(day * 86_400_000)
  return new Date(utc.getUTCFullYear(), utc.getUTCMonth(), utc.getUTCDate())
}

/** The trend at each weighing. `weights` oldest first; the first weighing starts the trend. */
export function withTrend(weights: Weight[]): TrendPoint[] {
  let trend: number | undefined
  let previousDay = 0
  return weights.map(({ date, weightKg }) => {
    const day = dayNumber(date)
    if (trend === undefined) trend = weightKg
    else trend += (1 - (1 - DAILY_SMOOTHING) ** (day - previousDay)) * (weightKg - trend)
    previousDay = day
    return { date, day, weightKg, trendKg: trend }
  })
}
