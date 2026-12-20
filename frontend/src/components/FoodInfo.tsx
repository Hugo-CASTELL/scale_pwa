import { useTranslation } from 'react-i18next'
import type { Food } from '../lib/openFoodFacts'

/** Name, calories and macros of a food. Only spans, so it can go inside a button. */
export default function FoodInfo({ food }: { food: Food }) {
  const { t } = useTranslation()
  const { name, brand, kcal, protein, carbs, fat } = food

  return (
    <span className="flex min-w-0 flex-1 flex-col gap-0.5 text-left">
      <span className="wrap-anywhere text-ink">
        <span className="font-semibold">{name}</span>
        {brand && <span className="text-ink-2"> · {brand}</span>}
      </span>
      <span className="text-sm text-ink-2">
        {t('search.nutrition', {
          kcal: Math.round(kcal),
          protein: Math.round(protein),
          carbs: Math.round(carbs),
          fat: Math.round(fat),
        })}
      </span>
    </span>
  )
}
