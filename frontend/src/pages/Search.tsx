import { useEffect, useMemo, useState } from 'react'
import { X } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useLocation, useNavigate } from 'react-router'
import { Button, CircleButton } from '../components/Buttons'
import FoodEntry, { DEFAULT_GRAMS } from '../components/search/FoodEntry'
import NutritionSummary from '../components/search/NutritionSummary'
import SearchSheet from '../components/search/SearchSheet'
import { scaleFood, type Food } from '../lib/openFoodFacts'

/** A food to log, and how much of it. `grams` is null while its field is empty. */
type Entry = { food: Food; grams: number | null }

/** Full-screen search, opened from the footer. No Header or Footer: the cross goes back. */
export default function Search() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const location = useLocation()
  // In memory only for now. Each food keeps its `code`, to save it to the database later.
  const [entries, setEntries] = useState<Entry[]>([])

  useEffect(() => {
    document.title = t('search.title')
  }, [t])

  const selectedCodes = useMemo(() => new Set(entries.map(({ food }) => food.code)), [entries])

  const total = useMemo(
    () =>
      entries.reduce(
        (sum, { food, grams }) => {
          const scaled = scaleFood(food, grams ?? 0)
          return {
            kcal: sum.kcal + scaled.kcal,
            protein: sum.protein + scaled.protein,
            carbs: sum.carbs + scaled.carbs,
            fat: sum.fat + scaled.fat,
          }
        },
        { kcal: 0, protein: 0, carbs: 0, fat: 0 },
      ),
    [entries],
  )

  function close() {
    // Opened by URL or after signing in: there is no app page to go back to.
    const fromApp = (location.state as { fromApp?: boolean } | null)?.fromApp
    if (fromApp) void navigate(-1)
    else void navigate('/food-log', { replace: true })
  }

  function logFoods() {
    // TODO: save the entries to the food log. For now, only leaves the page.
    void navigate('/food-log', { replace: true })
  }

  function addFood(food: Food) {
    setEntries((entries) =>
      entries.some((entry) => entry.food.code === food.code) ? entries : [...entries, { food, grams: DEFAULT_GRAMS }],
    )
  }

  function removeFood(code: string) {
    setEntries((entries) => entries.filter((entry) => entry.food.code !== code))
  }

  function toggleFood(food: Food) {
    if (selectedCodes.has(food.code)) removeFood(food.code)
    else addFood(food)
  }

  function setGrams(code: string, grams: number | null) {
    setEntries((entries) => entries.map((entry) => (entry.food.code === code ? { ...entry, grams } : entry)))
  }

  return (
    <main className="flex h-svh flex-col gap-3 pt-[max(0.75rem,env(safe-area-inset-top))]">
      <h1 className="sr-only">{t('search.title')}</h1>
      <header className="flex shrink-0 items-center justify-between gap-3 px-page">
        <CircleButton variant="solid" icon={X} label={t('search.close')} onPress={close} className="-ml-2.5" />
        <p aria-live="polite" className="flex min-w-0 flex-1 justify-center text-sm text-ink">
          <span className="sr-only">{t('search.total')} </span>
          <NutritionSummary {...total} />
        </p>
        <Button className="shrink-0 px-4" isDisabled={entries.length === 0} onPress={logFoods}>
          {t('search.logFoods')}
        </Button>
      </header>
      <div className="flex min-h-0 flex-1 flex-col px-page">
        <section className="flex min-h-0 flex-1 flex-col overflow-y-auto rounded-lg border border-line scrollbar-none">
          {entries.length === 0 ? (
            <p className="m-auto text-sm text-ink-2">{t('search.empty')}</p>
          ) : (
            <ul className="divide-y divide-line">
              {entries.map(({ food, grams }) => (
                <li key={food.code} className="rounded-lg m-2">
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
      <SearchSheet onToggle={toggleFood} onAdd={addFood} selectedCodes={selectedCodes} />
    </main>
  )
}
