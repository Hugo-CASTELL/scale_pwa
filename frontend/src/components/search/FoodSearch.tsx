import { useEffect, useState } from 'react'
import { Check } from 'lucide-react'
import { Button } from 'react-aria-components'
import { useTranslation } from 'react-i18next'
import { searchFoods } from '../../lib/foodSearch'
import type { Food } from '../../lib/openFoodFacts'
import { useOnline } from '../../lib/useOnline'
import FoodInfo from './FoodInfo'
import TextInput from '../TextInput'

/** Open Food Facts asks apps not to search on every keystroke. */
const TYPING_PAUSE_MS = 800
const MIN_LENGTH = 2

type FoodSearchProps = {
  onSelect: (food: Food) => void
  selectedCodes: ReadonlySet<string>
}

/** Search bar and results from the USDA and Open Food Facts. */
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

  const current = result?.query === query ? result : null
  const foods = query.length >= MIN_LENGTH ? current?.foods : undefined

  function message() {
    if (foods?.length) return null
    if (!online) return t('search.offline')
    if (query.length < MIN_LENGTH) return t('search.hint')
    if (!current) return t('search.searching')
    return foods ? t('search.noResults') : t('search.error')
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
      {foods && foods.length > 0 && (
        <ul className="min-h-0 flex-1 divide-y divide-line overflow-y-auto px-page pb-3 scrollbar-none">
          {foods.map((food) => (
            <li key={food.code}>
              <Button
                onPress={() => onSelect(food)}
                className="flex w-full items-center gap-3 rounded-lg py-3 outline-none transition duration-150 data-[hovered]:bg-field data-[focus-visible]:outline-2 data-[focus-visible]:-outline-offset-2 data-[focus-visible]:outline-accent"
              >
                <FoodInfo food={food} />
                {selectedCodes.has(food.code) && (
                  <>
                    <Check className="size-5 shrink-0 text-accent" aria-hidden />
                    <span className="sr-only">{t('search.added')}</span>
                  </>
                )}
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
