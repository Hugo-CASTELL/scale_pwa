import { useEffect, useState } from 'react'
import { X } from 'lucide-react'
import { Button } from 'react-aria-components'
import { useTranslation } from 'react-i18next'
import { useLocation, useNavigate } from 'react-router'
import FoodInfo from '../components/FoodInfo'
import SearchSheet from '../components/SearchSheet'
import type { Food } from '../lib/openFoodFacts'

/** Full-screen search, opened from the footer. No Header or Footer: the cross goes back. */
export default function Search() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const location = useLocation()
  // In memory only for now. Each food keeps its `code`, to save it to the database later.
  const [foods, setFoods] = useState<Food[]>([])

  useEffect(() => {
    document.title = t('search.title')
  }, [t])

  function close() {
    // Opened by URL or after signing in: there is no app page to go back to.
    const fromApp = (location.state as { fromApp?: boolean } | null)?.fromApp
    if (fromApp) void navigate(-1)
    else void navigate('/food-log', { replace: true })
  }

  function addFood(food: Food) {
    setFoods((foods) => (foods.some(({ code }) => code === food.code) ? foods : [...foods, food]))
  }

  return (
    <main className="flex h-svh flex-col pt-[max(0.75rem,env(safe-area-inset-top))]">
      <h1 className="sr-only">{t('search.title')}</h1>
      <header className="flex shrink-0 items-center justify-end px-page">
        <Button
          aria-label={t('search.close')}
          onPress={close}
          className="-mr-2.5 flex size-11 items-center justify-center rounded-full outline-none transition duration-150 data-[hovered]:bg-field data-[focus-visible]:outline-2 data-[focus-visible]:outline-accent"
        >
          <X className="size-6" aria-hidden />
        </Button>
      </header>
      <section className="flex min-h-0 flex-1 flex-col overflow-y-auto px-page scrollbar-none">
        {foods.length === 0 ? (
          <p className="m-auto text-sm text-ink-2">{t('search.empty')}</p>
        ) : (
          <>
            <p className="text-xs text-ink-2">{t('search.per100g')}</p>
            <ul className="divide-y divide-line">
              {foods.map((food) => (
                <li key={food.code} className="flex py-3">
                  <FoodInfo food={food} />
                </li>
              ))}
            </ul>
          </>
        )}
      </section>
      <SearchSheet onSelect={addFood} selectedCodes={new Set(foods.map(({ code }) => code))} />
    </main>
  )
}
