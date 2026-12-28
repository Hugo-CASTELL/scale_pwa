import { useEffect, useMemo, useState } from 'react'
import { X } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useLocation, useNavigate, useSearchParams } from 'react-router'
import { localDate, localTime } from '@scale/shared'
import { Button, CircleButton } from '../components/Buttons'
import FoodEntry, { DEFAULT_GRAMS } from '../components/search/FoodEntry'
import NutritionSummary from '../components/search/NutritionSummary'
import LogTimePicker from '../components/search/LogTimePicker'
import SearchSheet, { type SearchTab } from '../components/search/SearchSheet'
import { logFoods } from '../lib/foodLog'
import { nowLocalTime, todayLocal } from '../lib/logTime'
import { scaleFood, sumNutrition, type Food } from '../lib/openFoodFacts'
import { isQuickAdd } from '../lib/quickAdd'

/** A food to log, and how much of it. `grams` is null while its field is empty. */
type Entry = { food: Food; grams: number | null }

/** Full-screen search, opened from the footer. No Header or Footer: the cross goes back. */
export default function Search() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const location = useLocation()
  // Only kept until they are logged.
  const [entries, setEntries] = useState<Entry[]>([])
  const [logFailed, setLogFailed] = useState(false)

  // When the foods will be logged, from the URL (`?date=2026-12-23&time=13:00`, set by the
  // Food Log's hour rows), else when the page was opened: it doesn't move while searching.
  const [searchParams, setSearchParams] = useSearchParams()
  const [opened] = useState(() => ({ date: todayLocal(), time: nowLocalTime() }))
  const date = localDate.safeParse(searchParams.get('date')).data ?? opened.date
  const time = localTime.safeParse(searchParams.get('time')).data ?? opened.time

  function setLogTime(date: string, time: string) {
    // Replaces the history entry instead of adding one: the cross must still leave the page.
    // Keeps `state`, which tells `close` whether we came from the app.
    void setSearchParams({ date, time }, { replace: true, state: location.state })
  }

  useEffect(() => {
    document.title = t('search.title')
  }, [t])

  const selectedCodes = useMemo(() => new Set(entries.map(({ food }) => food.code)), [entries])

  const total = useMemo(
    () => sumNutrition(entries.map(({ food, grams }) => scaleFood(food, grams ?? 0))),
    [entries],
  )

  // Set by the app's buttons: `fromApp` to go back on close, `tab` to open on another tab.
  const navState = location.state as { fromApp?: boolean; tab?: SearchTab } | null

  function close() {
    // Opened by URL or after signing in: there is no app page to go back to.
    if (navState?.fromApp) void navigate(-1)
    else void navigate('/food-log', { replace: true })
  }

  async function submit() {
    try {
      await logFoods(
        entries.map(({ food, grams }) => ({
          date,
          time,
          code: food.code,
          name: food.name,
          brand: food.brand,
          kcal: food.kcal,
          protein: food.protein,
          carbs: food.carbs,
          fat: food.fat,
          // Quick adds: their values are totals, logged as 100 g. An empty or 0 field counts as the default.
          grams: isQuickAdd(food) ? 100 : grams || DEFAULT_GRAMS,
        })),
      )
    } catch (error) {
      console.error('[search] could not log the foods', error)
      setLogFailed(true)
      return
    }
    void navigate(`/food-log?date=${date}`, { replace: true })
  }

  function addFood(food: Food, grams = DEFAULT_GRAMS) {
    setEntries((entries) =>
      entries.some((entry) => entry.food.code === food.code) ? entries : [...entries, { food, grams }],
    )
  }

  function removeFood(code: string) {
    setEntries((entries) => entries.filter((entry) => entry.food.code !== code))
  }

  /** `grams`: for a recent food, the quantity it was last logged with. */
  function toggleFood(food: Food, grams?: number) {
    if (selectedCodes.has(food.code)) removeFood(food.code)
    else addFood(food, grams)
  }

  function setGrams(code: string, grams: number | null) {
    setEntries((entries) => entries.map((entry) => (entry.food.code === code ? { ...entry, grams } : entry)))
  }

  return (
    <main className="flex h-svh flex-col gap-3 pt-[max(0.75rem,env(safe-area-inset-top))]">
      <h1 className="sr-only">{t('search.title')}</h1>
      <header className="flex shrink-0 items-center justify-between gap-3 px-page">
        <CircleButton variant="discrete" icon={X} label={t('search.close')} onPress={close} className="-ml-2.5" />
        <p aria-live="polite" className="flex min-w-0 flex-1 justify-center text-sm text-ink">
          <span className="sr-only">{t('search.total')} </span>
          <NutritionSummary {...total} />
        </p>
        <Button className="shrink-0 px-4" isDisabled={entries.length === 0} onPress={() => void submit()}>
          {t('search.logFoods')}
        </Button>
      </header>
      <div className="shrink-0 px-page">
        <LogTimePicker date={date} time={time} onChange={setLogTime} />
      </div>
      {logFailed && (
        <p role="alert" className="mx-page shrink-0 rounded-xl bg-alert-soft p-3 text-sm text-alert">
          {t('search.logFailed')}
        </p>
      )}
      <div className="flex min-h-0 flex-1 flex-col px-page">
        <section className="flex min-h-0 flex-1 flex-col overflow-y-auto rounded-2xl border border-line scrollbar-none">
          {entries.length === 0 ? (
            <p className="m-auto text-sm text-ink-2">{t('search.empty')}</p>
          ) : (
            <ul className="divide-y divide-line">
              {entries.map(({ food, grams }) => (
                <li key={food.code} className="m-2 rounded-xl">
                  <FoodEntry
                    food={food}
                    grams={grams}
                    onGramsChange={(grams) => setGrams(food.code, grams)}
                    onRemove={() => removeFood(food.code)}
                  />
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
      <SearchSheet initialTab={navState?.tab} onToggle={toggleFood} onAdd={(food, grams) => addFood(food, grams)} selectedCodes={selectedCodes} />
    </main>
  )
}
