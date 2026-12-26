import { useEffect, useMemo, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useNavigate, useSearchParams } from 'react-router'
import type { FoodLogEntry } from '@scale/shared'
import { CircleButton } from '../components/Buttons'
import EntryDialog from '../components/EntryDialog'
import FoodInfo from '../components/search/FoodInfo'
import NutritionSummary from '../components/search/NutritionSummary'
import SwipeToRemove from '../components/SwipeToRemove'
import { deleteEntry, useDay } from '../lib/foodLog'
import { addDays, hourLabel, hourOf, nowLocalTime, todayLocal } from '../lib/logTime'
import { scaleFood, sumNutrition } from '../lib/openFoodFacts'
import { planOn, usePlans } from '../lib/plans'
import { isQuickAdd } from '../lib/quickAdd'
import { useDayName, useLogDate } from '../lib/useLogDate'

/**
 * A logged food, under its hour: what it brought for the quantity eaten. Swipe left to delete.
 * A grid of three columns, the time one as wide as the hour's (w-12, gap 3) so they line up.
 * `showTime`: its time differs from the food above (or it is the first), so the time is written.
 * Tap it to edit it.
 */
type EntryRowProps = { entry: FoodLogEntry; showTime: boolean; onDelete: () => void; onEdit: () => void }

function EntryRow({ entry, showTime, onDelete, onEdit }: EntryRowProps) {
  const { t } = useTranslation()

  return (
    <SwipeToRemove label={t('foodLog.delete')} onRemove={onDelete} onPress={onEdit}>
      <div className="grid grid-cols-[3rem_minmax(0,1fr)_auto] items-center gap-x-3 px-page">
        {/* The time, or for the same time again, a dot in its place. */}
        <div className="relative w-fit">
          {showTime ? (
            <span className="text-xs text-ink-2 italic tabular-nums">{entry.time}</span>
          ) : (
            <>
              {/* Keeps the column as wide as a written time, so the dot sits under the times above. */}
              <span aria-hidden className="invisible text-xs italic tabular-nums">{entry.time}</span>
              <span className="sr-only">{entry.time}</span>
              <span aria-hidden className="absolute top-1/2 left-1/2 size-1.5 -translate-1/2 rounded-full bg-line" />
            </>
          )}
        </div>
        <div className="py-2">
          <FoodInfo food={scaleFood(entry, entry.grams)} scaled />
        </div>
        {/* Quick adds are totals: their 100 g means nothing to the user. */}
        <span className="py-2 text-xs text-ink-2">
          {!isQuickAdd(entry) && t('search.perGrams', { grams: entry.grams })}
        </span>
      </div>
    </SwipeToRemove>
  )
}

/**
 * One day of food, as a timeline from 00:00 to 23:00: the total of each hour, with its
 * foods under it. Pressing an hour opens the search, ready to log at that hour.
 * The day is in the URL (`?date=2026-12-23`), today when there is none; the Header
 * shows its name. The Food Log tab of the footer links to today.
 */
export default function FoodLog() {
  const { t } = useTranslation()
  const [, setSearchParams] = useSearchParams()
  const navigate = useNavigate()
  const date = useLogDate()
  const dayName = useDayName(date, 'long')
  const day = useDay(date)
  const plans = usePlans()
  // The plan in force that day: a past day keeps the goal it had.
  const plan = plans.status === 'ready' ? planOn(plans.plans, date) : null
  const [deleteFailed, setDeleteFailed] = useState(false)
  // The entry stays set after closing, so the dialog keeps its content while it fades out.
  const [editing, setEditing] = useState<FoodLogEntry | null>(null)
  const [editOpen, setEditOpen] = useState(false)

  const entries = useMemo(() => (day.status === 'ready' ? day.entries : []), [day])
  // 24 lists, one per hour. The entries come sorted by time, so each list is too.
  const hours = useMemo(() => {
    const hours: FoodLogEntry[][] = Array.from({ length: 24 }, () => [])
    for (const entry of entries) hours[hourOf(entry.time)]!.push(entry)
    return hours
  }, [entries])
  const dayTotal = useMemo(() => sumNutrition(entries.map((entry) => scaleFood(entry, entry.grams))), [entries])

  const currentHour = date === todayLocal() ? hourOf(nowLocalTime()) : null

  // Opening today: show the current hour, in the middle of the screen.
  const currentHourRow = useRef<HTMLLIElement>(null)
  const ready = day.status === 'ready'
  useEffect(() => {
    if (ready) currentHourRow.current?.scrollIntoView({ block: 'center' })
  }, [ready, date])

  function goTo(day: string) {
    // Replaces the history entry: going through days doesn't make "back" walk through them.
    void setSearchParams(day === todayLocal() ? {} : { date: day }, { replace: true })
    setDeleteFailed(false)
  }

  function remove(id: string) {
    setDeleteFailed(false)
    deleteEntry(id).catch((error: unknown) => {
      console.error('[foodLog] could not delete the entry', error)
      setDeleteFailed(true)
    })
  }

  return (
    <main className="flex flex-1 flex-col gap-4 pb-6">
      {/* Sticks under the Header while the timeline scrolls: the day's total stays in sight. */}
      <div className="sticky top-(--header-h) z-10 flex items-center gap-2 border-b border-line bg-paper px-page pb-2">
        <CircleButton
          variant="ghost"
          icon={ChevronLeft}
          label={t('foodLog.previousDay')}
          onPress={() => goTo(addDays(date, -1))}
          className="-ml-2.5"
        />
        <p aria-live="polite" className="flex min-w-0 flex-1 justify-center font-semibold">
          {/* The Header shows the day's name, but a screen reader should hear which day this total is for. */}
          <span className="sr-only">{t('foodLog.dayTotal', { day: dayName })} </span>
          <NutritionSummary {...dayTotal} target={plan?.result} />
        </p>
        <CircleButton
          variant="ghost"
          icon={ChevronRight}
          label={t('foodLog.nextDay')}
          onPress={() => goTo(addDays(date, 1))}
          className="-mr-2.5"
        />
      </div>

      {day.status === 'error' && (
        <p role="alert" className="mx-page rounded-xl bg-alert-soft p-3 text-sm text-alert">
          {t('foodLog.readFailed')}
        </p>
      )}
      {deleteFailed && (
        <p role="alert" className="mx-page rounded-xl bg-alert-soft p-3 text-sm text-alert">
          {t('foodLog.deleteFailed')}
        </p>
      )}

      {/* Not shown while loading (a few ms): the rows would jump when the entries arrive. */}
      {ready && (
        <ol className="-mt-4 border-b border-line">
          {hours.map((hourEntries, hour) => {
            const time = hourLabel(hour)
            const isCurrent = hour === currentHour
            return (
              <li key={hour} ref={isCurrent ? currentHourRow : undefined} className="border-t border-line first:border-t-0">
                <div className="flex min-h-11 items-center gap-3 px-page py-2">
                  <span className={`w-12 text-sm tabular-nums ${isCurrent ? 'font-black text-accent' : 'text-ink-2'}`}>
                    {time}
                  </span>
                  {hourEntries.length > 0 && (
                    <span className="text-sm font-semibold">
                      <span className="sr-only">{t('foodLog.hourTotal')} </span>
                      <NutritionSummary {...sumNutrition(hourEntries.map((entry) => scaleFood(entry, entry.grams)))} />
                    </span>
                  )}
                  <CircleButton
                    variant="discrete"
                    size="sm"
                    icon={Plus}
                    label={t('foodLog.addFoodAt', { time })}
                    onPress={() => void navigate(`/search?date=${date}&time=${time}`, { state: { fromApp: true } })}
                    className="ml-auto"
                  />
                </div>
                {hourEntries.length > 0 && (
                  <ul>
                    {hourEntries.map((entry, i) => (
                      <li key={entry.id}>
                        <EntryRow
                          entry={entry}
                          showTime={entry.time !== hourEntries[i - 1]?.time}
                          onDelete={() => remove(entry.id)}
                          onEdit={() => {
                            setEditing(entry)
                            setEditOpen(true)
                          }}
                        />
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            )
          })}
        </ol>
      )}

      <EntryDialog entry={editing} isOpen={editOpen} onOpenChange={setEditOpen} />
    </main>
  )
}
