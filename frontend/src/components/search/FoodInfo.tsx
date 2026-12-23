import { useTranslation } from 'react-i18next'
import type { Food } from '../../lib/openFoodFacts'
import NutritionSummary from './NutritionSummary'

type FoodInfoProps = {
  food: Food
  /** Set when the nutrition is already scaled to a quantity shown elsewhere: hides "100 g". */
  scaled?: boolean
}

/** Name, calories and macros of a food. Only spans, so it can go inside a button. */
export default function FoodInfo({ food, scaled = false }: FoodInfoProps) {
  const { t } = useTranslation()
  const { name, brand } = food

  return (
    <span className="flex min-w-0 flex-1 flex-col gap-0.5 text-left">
      <span className="wrap-anywhere text-ink">
        <span className="font-semibold">{name}</span>
        {brand && <span className="text-ink-2"> · {brand}</span>}
      </span>
      <span className="flex items-center gap-3 text-sm text-ink-2">
        <NutritionSummary {...food} />
        {!scaled && <span>{t('search.perGrams', { grams: 100 })}</span>}
      </span>
    </span>
  )
}
