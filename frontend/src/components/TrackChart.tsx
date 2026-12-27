import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { kgToLb, type TrackWeight } from '@scale/shared'
import { addDays } from '../lib/logTime'
import { dayNumber, dayToDate } from '../lib/weightTrend'
import { useWidth, yTicks } from './chart'

/**
 * The days drawn, today included. Fewer than the verdict looks at (WINDOW_DAYS): enough to see the
 * trend of the last two weeks, without the chart reading like a record of every weigh-in.
 */
export const CHART_DAYS = 14
const HEIGHT = 150
const MARGIN = { top: 8, right: 8, bottom: 22, left: 36 }
/** The y axis spans at least this, in kg: a steady weight must look steady, not like a cliff of 300 g. */
const MIN_RANGE_KG = 2

type TrackChartProps = {
  /** Every weigh-in, oldest first: the average of the first days shown needs the week before. */
  weights: readonly TrackWeight[]
  today: string
  /** Where the counted weigh-ins start, and the planned pace (kg a week) to draw from there. Null: no planned line. */
  planned: { from: string; kgPerWeek: number } | null
  imperial: boolean
}

/** The average of the weigh-ins in the 7 days up to each one. */
function rollingAverage(weights: readonly TrackWeight[], shown: readonly TrackWeight[]) {
  return shown.map(({ date }) => {
    const from = addDays(date, -6)
    const week = weights.filter((weight) => weight.date >= from && weight.date <= date)
    return { day: dayNumber(date), date, kg: week.reduce((sum, { weightKg }) => sum + weightKg, 0) / week.length }
  })
}

/**
 * The last 2 weeks: the weigh-ins as faint dots, their rolling 7-day average as the main line, and
 * the planned pace dotted. Hidden from screen readers: the figures under it say the same.
 */
export default function TrackChart({ weights, today, planned, imperial }: TrackChartProps) {
  const { t, i18n } = useTranslation()
  const locale = i18n.resolvedLanguage ?? 'en'
  const [ref, width] = useWidth()
  const shortDate = useMemo(() => new Intl.DateTimeFormat(locale, { month: 'short', day: 'numeric' }), [locale])
  const unit = (kg: number) => (imperial ? kgToLb(kg) : kg)

  const chartFrom = addDays(today, -(CHART_DAYS - 1))
  const fromDay = dayNumber(chartFrom)
  const toDay = dayNumber(today)
  const shown = weights.filter(({ date }) => date >= chartFrom && date <= today)
  const average = rollingAverage(weights, shown)

  // From the average on the first counted weigh-in shown, at the planned pace, to today.
  const start = planned ? average.find(({ date }) => date >= planned.from) : undefined
  const plannedLine =
    planned && start ? { x1: start.day, y1: start.kg, x2: toDay, y2: start.kg + (planned.kgPerWeek / 7) * (toDay - start.day) } : null

  const values = [...shown.map(({ weightKg }) => weightKg), ...average.map(({ kg }) => kg), ...(plannedLine ? [plannedLine.y1, plannedLine.y2] : [])].map(unit)
  let min = Math.min(...values)
  let max = Math.max(...values)
  const minRange = unit(MIN_RANGE_KG)
  if (max - min < minRange) {
    const middle = (min + max) / 2
    min = middle - minRange / 2
    max = middle + minRange / 2
  }
  const ticks = yTicks(min, max)
  const yMin = ticks[0]!
  const yMax = ticks.at(-1)!

  const plotWidth = Math.max(width - MARGIN.left - MARGIN.right, 1)
  const plotHeight = HEIGHT - MARGIN.top - MARGIN.bottom
  const x = (day: number) => MARGIN.left + ((day - fromDay) / (toDay - fromDay)) * plotWidth
  /** A value in the unit shown, then a weight in kg. */
  const yOf = (value: number) => MARGIN.top + (1 - (value - yMin) / (yMax - yMin)) * plotHeight
  const y = (kg: number) => yOf(unit(kg))
  const averagePath = average.map((point, i) => `${i ? 'L' : 'M'}${x(point.day)},${y(point.kg)}`).join('')
  const tickFormat = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 })

  return (
    <div ref={ref} aria-hidden className="flex flex-col gap-2">
      <svg width={width} height={HEIGHT} className="block select-none">
        {ticks.map((tick) => (
          <g key={tick}>
            <line x1={MARGIN.left} x2={width - MARGIN.right} y1={yOf(tick)} y2={yOf(tick)} className="stroke-line" strokeWidth={1} />
            <text x={MARGIN.left - 8} y={yOf(tick)} dy="0.32em" textAnchor="end" className="fill-ink-2 text-xs tabular-nums">
              {tickFormat.format(tick)}
            </text>
          </g>
        ))}
        <text x={MARGIN.left} y={HEIGHT - 6} className="fill-ink-2 text-xs">
          {shortDate.format(dayToDate(fromDay))}
        </text>
        <text x={width - MARGIN.right} y={HEIGHT - 6} textAnchor="end" className="fill-ink-2 text-xs">
          {shortDate.format(dayToDate(toDay))}
        </text>

        {shown.map(({ date, weightKg }) => (
          <circle key={date} cx={x(dayNumber(date))} cy={y(weightKg)} r={2.5} className="fill-ink-2" opacity={0.4} />
        ))}
        {plannedLine && (
          <line
            x1={x(plannedLine.x1)}
            y1={y(plannedLine.y1)}
            x2={x(plannedLine.x2)}
            y2={y(plannedLine.y2)}
            className="stroke-ink-2"
            strokeWidth={1.5}
            strokeDasharray="2 4"
            strokeLinecap="round"
          />
        )}
        <path d={averagePath} fill="none" className="stroke-accent" strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round" />
      </svg>
      <p className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-2">
        <span className="flex items-center gap-1.5">
          <span className="size-2 rounded-full bg-ink-2 opacity-40" />
          {t('track.onTrack.chart.scale')}
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-0.5 w-3 rounded-full bg-accent" />
          {t('track.onTrack.chart.average')}
        </span>
        {plannedLine && (
          <span className="flex items-center gap-1.5">
            <span className="w-3 border-t-2 border-dotted border-ink-2" />
            {t('track.onTrack.chart.planned')}
          </span>
        )}
      </p>
    </div>
  )
}
