import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Switch, ToggleButton, ToggleButtonGroup, type Key } from 'react-aria-components'
import WeightChart from '../components/WeightChart'
import { todayLocal } from '../lib/logTime'
import { dayNumber, withTrend } from '../lib/weightTrend'
import { useWeights } from '../lib/weights'

/** The periods the chart can show, in days back from today. `all`: since the first weighing. */
const RANGES = { '3d': 3, '1w': 7, '1m': 30, '3m': 91, '6m': 182, '1y': 365, all: null } as const
type Range = keyof typeof RANGES

function RangePicker({ range, onChange }: { range: Range; onChange: (range: Range) => void }) {
  const { t } = useTranslation()
  return (
    <ToggleButtonGroup
      aria-label={t('track.rangeLabel')}
      selectionMode="single"
      disallowEmptySelection
      selectedKeys={[range]}
      onSelectionChange={(keys: Set<Key>) => onChange([...keys][0] as Range)}
      className="flex self-start rounded-full border border-line p-0.5"
    >
      {(Object.keys(RANGES) as Range[]).map((key) => (
        <ToggleButton
          key={key}
          id={key}
          aria-label={t(`track.ranges.${key}.label`)}
          className={[
            'rounded-full px-2.5 py-0.5 text-xs text-ink-2 outline-none transition duration-150',
            'data-[hovered]:text-ink data-[selected]:bg-ink data-[selected]:font-semibold data-[selected]:text-paper',
            'data-[focus-visible]:outline-2 data-[focus-visible]:outline-offset-2 data-[focus-visible]:outline-accent',
          ].join(' ')}
        >
          {t(`track.ranges.${key}.short`)}
        </ToggleButton>
      ))}
    </ToggleButtonGroup>
  )
}

function ScaleSwitch({ isSelected, onChange }: { isSelected: boolean; onChange: (selected: boolean) => void }) {
  const { t } = useTranslation()
  return (
    <Switch isSelected={isSelected} onChange={onChange} className="group flex items-center gap-2 text-sm text-ink-2 outline-none">
      <span
        aria-hidden
        className={[
          'flex h-5 w-9 shrink-0 items-center rounded-full border border-line bg-field p-0.5 transition duration-150',
          'group-data-[selected]:border-accent group-data-[selected]:bg-accent',
          'group-data-[focus-visible]:outline-2 group-data-[focus-visible]:outline-offset-2 group-data-[focus-visible]:outline-accent',
        ].join(' ')}
      >
        <span className="size-4 rounded-full bg-ink-2 transition duration-150 group-data-[selected]:translate-x-4 group-data-[selected]:bg-paper" />
      </span>
      {t('track.showScale')}
    </Switch>
  )
}

/** Weight over time: the trend by default, the scale's own weights on demand. */
function WeightSection() {
  const { t } = useTranslation()
  const weights = useWeights()
  const [range, setRange] = useState<Range>('3m')
  const [showScale, setShowScale] = useState(false)

  // Over the whole history: the trend at the start of a period depends on the weeks before it.
  const allPoints = useMemo(() => (weights.status === 'ready' ? withTrend(weights.weights) : []), [weights])

  if (weights.status === 'loading') return null
  if (weights.status === 'error') {
    return <p className="rounded-xl bg-alert-soft p-3 text-sm text-alert">{t('track.readFailed')}</p>
  }
  if (allPoints.length === 0) {
    return <p className="rounded-2xl border border-line p-4 text-sm text-ink-2">{t('track.empty')}</p>
  }

  const today = dayNumber(todayLocal())
  const lastDay = Math.max(today, allPoints.at(-1)!.day)
  const days = RANGES[range]
  const fromDay = days === null ? Math.min(allPoints[0]!.day, lastDay - 7) : lastDay - days
  const points = allPoints.filter((point) => point.day >= fromDay)

  return (
    <section aria-labelledby="weight-heading" className="flex flex-col gap-4">
      {/* Named for screen readers: the chart's readout already shows the latest trend. */}
      <h2 id="weight-heading" className="sr-only">
        {t('track.weightTrend')}
      </h2>

      <RangePicker range={range} onChange={setRange} />

      {points.length === 0 ? (
        <p className="rounded-2xl border border-line p-4 text-sm text-ink-2">{t('track.emptyRange')}</p>
      ) : (
        <WeightChart points={points} fromDay={fromDay} toDay={lastDay} showScale={showScale} />
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <ScaleSwitch isSelected={showScale} onChange={setShowScale} />
        {/* Legend: only with two kinds of marks. */}
        {showScale && points.length > 0 && (
          <p className="flex items-center gap-3 text-xs text-ink-2">
            <span className="flex items-center gap-1.5">
              <span aria-hidden className="h-0.5 w-3 rounded-full bg-accent" />
              {t('track.trend')}
            </span>
            <span className="flex items-center gap-1.5">
              <span aria-hidden className="size-2 rounded-full bg-ink-2 opacity-60" />
              {t('track.scale')}
            </span>
          </p>
        )}
      </div>

    </section>
  )
}

export default function Track() {
  return (
    <main className="flex flex-1 flex-col gap-6 px-page py-6">
      <WeightSection />
    </main>
  )
}
