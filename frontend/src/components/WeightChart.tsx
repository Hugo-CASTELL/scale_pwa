import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { dayToDate, type TrendPoint } from '../lib/weightTrend'

const HEIGHT = 220
/** Room around the plot: y labels on the left, the latest value on the right, dates below. */
const MARGIN = { top: 12, right: 48, bottom: 24, left: 36 }
/** Clean steps for the y axis, in kg. */
const STEPS = [0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 50]

/** Gridlines every `step` kg, from a round number under `min` to one over `max`, about 4 of them. */
function yTicks(min: number, max: number): number[] {
  const step = STEPS.find((step) => (max - min) / step <= 4) ?? STEPS.at(-1)!
  const first = Math.floor(min / step) * step
  const last = Math.ceil(max / step) * step
  const ticks: number[] = []
  // Rounded: 0.1 steps add up to 72.30000000001.
  for (let tick = first; tick <= last + step / 2; tick += step) ticks.push(Math.round(tick * 10) / 10)
  return ticks
}

/** Keeps the latest width of an element: the chart is drawn in pixels. */
function useWidth() {
  const ref = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(320)
  useEffect(() => {
    const element = ref.current
    if (!element) return
    const observer = new ResizeObserver(([entry]) => setWidth(entry!.contentRect.width))
    observer.observe(element)
    return () => observer.disconnect()
  }, [])
  return [ref, width] as const
}

type WeightChartProps = {
  /** The weighings to draw, oldest first. */
  points: TrendPoint[]
  /** First and last day of the x axis (days since 1970). */
  fromDay: number
  toDay: number
  /** Also draw what the scale said, as dots behind the trend. */
  showScale: boolean
}

/**
 * The weight trend as a line, and optionally the scale's weights as dots. Hover, drag, or
 * focus it and use the arrow keys: a crosshair snaps to the nearest weighing and the row
 * above the plot shows its values. With nothing picked, that's the latest weighing.
 */
export default function WeightChart({ points, fromDay, toDay, showScale }: WeightChartProps) {
  const { t, i18n } = useTranslation()
  const locale = i18n.resolvedLanguage ?? 'en'
  const [ref, width] = useWidth()
  /** The day picked on the chart; null: the latest. A date, not an index: a new period keeps it if it's still there. */
  const [picked, setPicked] = useState<string | null>(null)

  const kg = useMemo(() => new Intl.NumberFormat(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 }), [locale])
  const tickDate = useMemo(
    () =>
      new Intl.DateTimeFormat(
        locale,
        toDay - fromDay > 400 ? { month: 'short', year: '2-digit' } : { month: 'short', day: 'numeric' },
      ),
    [locale, fromDay, toDay],
  )
  const tooltipDate = useMemo(() => new Intl.DateTimeFormat(locale, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }), [locale])

  // The y axis fits what is drawn: the scale's weights stray further than the trend.
  const values = points.flatMap((point) => (showScale ? [point.trendKg, point.weightKg] : [point.trendKg]))
  const ticks = yTicks(Math.min(...values), Math.max(...values))
  const yMin = ticks[0]!
  const yMax = Math.max(ticks.at(-1)!, yMin + 0.1)

  const plotWidth = Math.max(width - MARGIN.left - MARGIN.right, 1)
  const plotHeight = HEIGHT - MARGIN.top - MARGIN.bottom
  const span = Math.max(toDay - fromDay, 1)
  const x = (day: number) => MARGIN.left + ((day - fromDay) / span) * plotWidth
  const y = (value: number) => MARGIN.top + (1 - (value - yMin) / (yMax - yMin)) * plotHeight

  const trendPath = points.map((point, i) => `${i ? 'L' : 'M'}${x(point.day)},${y(point.trendKg)}`).join('')
  const last = points.at(-1)
  // Start, middle and end: more labels run into each other on a phone.
  const dateTicks = [0, 1, 2].map((i) => fromDay + Math.round((i * span) / 2))

  /** The weighing nearest to the pointer, by date. */
  function pointAt(e: PointerEvent<SVGSVGElement>) {
    const left = e.currentTarget.getBoundingClientRect().left
    const day = fromDay + ((e.clientX - left - MARGIN.left) / plotWidth) * span
    let nearest = 0
    points.forEach((point, i) => {
      if (Math.abs(point.day - day) < Math.abs(points[nearest]!.day - day)) nearest = i
    })
    setPicked(points[nearest]!.date)
  }

  // The picked day, or the latest when none is (or it's outside the period).
  const lastIndex = points.length - 1
  const pickedIndex = points.findIndex((point) => point.date === picked)
  const activeIndex = pickedIndex === -1 ? lastIndex : pickedIndex
  const shown = points[activeIndex]

  function onKeyDown(e: KeyboardEvent) {
    const moves: Record<string, number> = {
      ArrowLeft: Math.max(activeIndex - 1, 0),
      ArrowRight: Math.min(activeIndex + 1, lastIndex),
      Home: 0,
      End: lastIndex,
    }
    if (e.key in moves) {
      e.preventDefault()
      setPicked(points[moves[e.key]!]!.date)
    } else if (e.key === 'Escape') setPicked(null)
  }

  return (
    <div
      ref={ref}
      className="relative rounded-2xl outline-none focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent"
      tabIndex={0}
      role="group"
      aria-label={t('track.chartLabel')}
      aria-roledescription={t('track.chartRole')}
      onKeyDown={onKeyDown}
      onBlur={() => setPicked(null)}
    >
      {/* The readout of the crosshair's day, the latest until another is picked. Above the
          plot, so a finger on the chart doesn't hide it. */}
      <div aria-live="polite" className="flex h-12 flex-col justify-end text-sm">
        {shown && (
          <>
            <p className="text-xs text-ink-2">{tooltipDate.format(dayToDate(shown.day))}</p>
            <p className="flex flex-wrap items-center gap-x-4">
              <span className="flex items-center gap-1.5 whitespace-nowrap">
                <span aria-hidden className="h-0.5 w-3 rounded-full bg-accent" />
                <span className="font-semibold tabular-nums">{t('track.kg', { value: kg.format(shown.trendKg) })}</span>
                <span className="text-ink-2">{t('track.trend')}</span>
              </span>
              <span className="flex items-center gap-1.5 whitespace-nowrap">
                <span aria-hidden className="size-2 rounded-full bg-ink-2" />
                <span className="font-semibold tabular-nums">{t('track.kg', { value: kg.format(shown.weightKg) })}</span>
                <span className="text-ink-2">{t('track.scale')}</span>
              </span>
            </p>
          </>
        )}
      </div>
      <svg
        width={width}
        height={HEIGHT}
        aria-hidden
        className="block touch-pan-y select-none"
        onPointerMove={pointAt}
        onPointerDown={pointAt}
        // A mouse leaving goes back to the latest day; a finger lifted keeps the day it was on.
        onPointerLeave={(e) => e.pointerType === 'mouse' && setPicked(null)}
      >
        {/* Gridlines and their weights. */}
        {ticks.map((tick) => (
          <g key={tick}>
            <line x1={MARGIN.left} x2={width - MARGIN.right} y1={y(tick)} y2={y(tick)} className="stroke-line" strokeWidth={1} />
            <text x={MARGIN.left - 8} y={y(tick)} dy="0.32em" textAnchor="end" className="fill-ink-2 text-xs tabular-nums">
              {Number.isInteger(tick) ? tick : kg.format(tick)}
            </text>
          </g>
        ))}
        {dateTicks.map((day, i) => (
          <text
            key={i}
            x={x(day)}
            y={HEIGHT - 6}
            textAnchor={i === 0 ? 'start' : i === 2 ? 'end' : 'middle'}
            className="fill-ink-2 text-xs"
          >
            {tickDate.format(dayToDate(day))}
          </text>
        ))}

        {/* The scale's weights: context, so grey and quieter than the trend. */}
        {showScale &&
          points.map((point) => (
            <circle key={point.date} cx={x(point.day)} cy={y(point.weightKg)} r={3} className="fill-ink-2" opacity={0.55} />
          ))}

        {shown && (
          <line x1={x(shown.day)} x2={x(shown.day)} y1={MARGIN.top} y2={HEIGHT - MARGIN.bottom} className="stroke-ink-2" strokeWidth={1} />
        )}

        <path d={trendPath} fill="none" className="stroke-accent" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />

        {/* The latest trend, named at the end of the line. */}
        {last && (
          <>
            <circle cx={x(last.day)} cy={y(last.trendKg)} r={4} className="fill-accent stroke-paper" strokeWidth={2} />
            <text x={x(last.day) + 8} y={y(last.trendKg)} dy="0.32em" className="fill-ink text-xs font-semibold tabular-nums">
              {kg.format(last.trendKg)}
            </text>
          </>
        )}

        {shown && (
          <>
            {showScale && <circle cx={x(shown.day)} cy={y(shown.weightKg)} r={4} className="fill-ink-2 stroke-paper" strokeWidth={2} />}
            <circle cx={x(shown.day)} cy={y(shown.trendKg)} r={5} className="fill-accent stroke-paper" strokeWidth={2} />
          </>
        )}
      </svg>

    </div>
  )
}
