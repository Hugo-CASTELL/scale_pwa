import { Flame } from 'lucide-react'
import { useTranslation } from 'react-i18next'

type NutritionSummaryProps = {
  kcal: number
  protein: number
  carbs: number
  fat: number
  className?: string
}

/** Calories with a flame, then macros: "540🔥 32P · 18F · 60C". Rounded to whole numbers. */
export default function NutritionSummary({ kcal, protein, carbs, fat, className }: NutritionSummaryProps) {
  const { t } = useTranslation()

  return (
    <span className={`flex items-center gap-3 ${className ?? ''}`}>
      <span className="inline-flex items-center gap-0.5">
        {t('search.kcal', { kcal: Math.round(kcal) })}
        <span className="sr-only">{t('search.kcalUnit')}</span>
        <Flame aria-hidden className="size-[0.75em] shrink-0 stroke-3" />
      </span>
      <span>
        {t('search.macros', {
          protein: Math.round(protein),
          carbs: Math.round(carbs),
          fat: Math.round(fat),
        })}
      </span>
    </span>
  )
}
