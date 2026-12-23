import { useEffect, useMemo, useState } from 'react'
import { Check, History } from 'lucide-react'
import { Button } from 'react-aria-components'
import { useTranslation } from 'react-i18next'
import { searchFoods } from '../../lib/foodSearch'
import type { Food } from '../../lib/openFoodFacts'
import { matchRecent, useRecentFoods } from '../../lib/recentFoods'
import { useOnline } from '../../lib/useOnline'
import FoodInfo from './FoodInfo'
import TextInput from '../TextInput'

/** Open Food Facts asks apps not to search on every keystroke. */
const TYPING_PAUSE_MS = 800
const MIN_LENGTH = 2
/** Recent foods shown before typing, and above the results while searching. */
const MAX_RECENT = 20
const MAX_RECENT_MATCHES = 5

type FoodSearchProps = {
  /** `grams`: the quantity to add it with, for a recent food (its last one). */
  onSelect: (food: Food, grams?: number) => void
  selectedCodes: ReadonlySet<string>
}

const headingStyle = 'flex items-center gap-1.5 pt-3 pb-1 text-xs font-semibold text-ink-2 uppercase'

type FoodRowProps = { food: Food; selected: boolean; onPress: () => void }

function FoodRow({ food, selected, onPress }: FoodRowProps) {
  const { t } = useTranslation()
  return (
    <li>
      <Button
        onPress={onPress}
        className="flex w-full items-center gap-3 rounded-lg py-3 outline-none transition duration-150 data-[hovered]:bg-field data-[focus-visible]:outline-2 data-[focus-visible]:-outline-offset-2 data-[focus-visible]:outline-accent"
      >
        <FoodInfo food={food} />
        {selected && (
          <>
            <Check className="size-5 shrink-0 text-accent" aria-hidden />
            <span className="sr-only">{t('search.added')}</span>
          </>
        )}
      </Button>
    </li>
  )
}

/** Search bar, the foods logged lately (from this device), then results from the USDA and Open Food Facts. */
export default function FoodSearch({ onSelect, selectedCodes }: FoodSearchProps) {
  const { t } = useTranslation()
  const online = useOnline()
  const [text, setText] = useState('')
  // Remembers its query: until it matches the current one, a search is pending. No foods: it failed.
  const [result, setResult] = useState<{ query: string; foods?: Food[] } | null>(null)

  const query = text.trim()
  const canSearch = online && query.length >= MIN_LENGTH

  useEffect(() => {
    if (!canSearch) return
    const controller = new AbortController()
    const timer = setTimeout(async () => {
      let foods: Food[] | undefined
      try {
        foods = await searchFoods(query, controller.signal)
      } catch {
        // Shown as an error below, unless the search was aborted.
      }
      if (!controller.signal.aborted) setResult({ query, foods })
    }, TYPING_PAUSE_MS)
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [query, canSearch])

  const recents = useRecentFoods()
  const recentShown = useMemo(
    () =>
      query.length < MIN_LENGTH
        ? recents.slice(0, MAX_RECENT)
        : matchRecent(recents, query).slice(0, MAX_RECENT_MATCHES),
    [recents, query],
  )

  const current = result?.query === query ? result : null
  // Without the foods already shown as recent.
  const foods = useMemo(() => {
    if (query.length < MIN_LENGTH || !current?.foods) return undefined
    const recentCodes = new Set(recentShown.map(({ food }) => food.code))
    return current.foods.filter((food) => !recentCodes.has(food.code))
  }, [query, current, recentShown])

  function message() {
    if (foods?.length) return null
    if (!online) return t('search.offline')
    // With recent foods to show, the hint and "nothing found" would only be noise.
    if (query.length < MIN_LENGTH) return recentShown.length ? null : t('search.hint')
    if (!current) return t('search.searching')
    if (!foods) return t('search.error')
    return recentShown.length ? null : t('search.noResults')
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <div className="flex shrink-0 flex-col gap-1 px-page pt-1">
        <TextInput
          type="search"
          enterKeyHint="search"
          autoComplete="off"
          aria-label={t('search.inputLabel')}
          placeholder={t('search.placeholder')}
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        <p className="text-xs text-ink-2">{t('search.per100g')}</p>
      </div>
      {/* Always rendered, so screen readers announce changes. Empty, the margin cancels the gap. */}
      <p role="status" className="px-page text-center text-sm text-ink-2 empty:-mt-3">
        {message()}
      </p>
      {(recentShown.length > 0 || (foods && foods.length > 0)) && (
        <div className="min-h-0 flex-1 overflow-y-auto px-page pb-3 scrollbar-none">
          {recentShown.length > 0 && (
            <section aria-labelledby="search-recent">
              <h2 id="search-recent" className={headingStyle}>
                <History className="size-4" aria-hidden />
                {t('search.recent')}
              </h2>
              <ul className="divide-y divide-line">
                {recentShown.map(({ food, grams }) => (
                  <FoodRow
                    key={food.code}
                    food={food}
                    selected={selectedCodes.has(food.code)}
                    onPress={() => onSelect(food, grams)}
                  />
                ))}
              </ul>
            </section>
          )}
          {foods && foods.length > 0 && (
            <section aria-labelledby={recentShown.length > 0 ? 'search-results' : undefined}>
              {recentShown.length > 0 && (
                <h2 id="search-results" className={headingStyle}>
                  {t('search.results')}
                </h2>
              )}
              <ul className="divide-y divide-line">
                {foods.map((food) => (
                  <FoodRow
                    key={food.code}
                    food={food}
                    selected={selectedCodes.has(food.code)}
                    onPress={() => onSelect(food)}
                  />
                ))}
              </ul>
            </section>
          )}
        </div>
      )}
    </div>
  )
}
