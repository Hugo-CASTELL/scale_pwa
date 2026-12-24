import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { scaleFood, type Food } from '../../lib/openFoodFacts'
import { parseDecimal } from '../../lib/parseDecimal'
import { isQuickAdd } from '../../lib/quickAdd'
import SwipeToRemove from '../SwipeToRemove'
import TextInput from '../TextInput'
import FoodInfo from './FoodInfo'

export const DEFAULT_GRAMS = 100

/** Up to 5 digits, then up to 3 decimals. A comma too: some keyboards only have that. */
export const GRAMS_PATTERN = /^\d{0,5}([.,]\d{0,3})?$/

type FoodEntryProps = {
  food: Food
  /** Null while the field is empty. */
  grams: number | null
  onGramsChange: (grams: number | null) => void
  onRemove: () => void
}

/** A food added on the search page: its nutrition for the quantity typed next to it. Swipe left to remove. */
export default function FoodEntry({ food, grams, onGramsChange, onRemove }: FoodEntryProps) {
  const { t } = useTranslation()
  // The typed text, not the number: "12." or "0,5" must stay as they are while typing.
  const [text, setText] = useState(grams === null ? '' : String(grams))

  function commit(value: string) {
    setText(value)
    onGramsChange(parseDecimal(value))
  }

  return (
    <SwipeToRemove label={t('search.remove')} onRemove={onRemove}>
      <div className="flex items-center justify-between gap-2 px-3 py-3">
        <FoodInfo food={scaleFood(food, grams ?? 0)} scaled />
        {/* Quick adds are totals already: no quantity to type. The width is set on the label: TextInput is always full width. */}
        {!isQuickAdd(food) && (
          <label className="flex w-18 shrink-0 flex-col items-center">
            <TextInput
              className="px-1! text-center"
              inputMode="decimal"
              enterKeyHint="done"
              autoComplete="off"
              aria-label={t('search.gramsLabel')}
              value={text}
              onChange={(e) => {
                if (GRAMS_PATTERN.test(e.target.value)) commit(e.target.value)
              }}
              onBlur={() => {
                // Left empty or at 0, the food would count for nothing: back to the default.
                if (!grams) commit(String(DEFAULT_GRAMS))
                // Tidies "12." or "012,50" into "12" or "12.5".
                else setText(String(grams))
              }}
            />
            <span aria-hidden className="text-xs text-ink-2">{t('search.g')}</span>
          </label>
        )}
      </div>
    </SwipeToRemove>
  )
}
