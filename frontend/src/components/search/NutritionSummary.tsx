import { Flame } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import type { PlanResult } from '@scale/shared'

type NutritionSummaryProps = {
  kcal: number
  protein: number
  carbs: number
  fat: number
  /** The day's goal: each figure becomes "eaten / goal". Macros only if the goal has them. */
  target?: Pick<PlanResult, 'kcal' | 'macros'> | null
  className?: string
}

/** Calories with a flame, then macros: "540🔥 32P · 18F · 60C". Rounded to whole numbers. */
export default function NutritionSummary({ kcal, protein, carbs, fat, target, className }: NutritionSummaryProps) {
  const { t } = useTranslation()
  const eaten = { kcal: Math.round(kcal), protein: Math.round(protein), carbs: Math.round(carbs), fat: Math.round(fat) }

  if (!target) {
    return (
      <span className={`flex items-center gap-3 ${className ?? ''}`}>
        <span className="inline-flex items-center gap-0.5">
          {t('search.kcal', { kcal: eaten.kcal })}
          <span className="sr-only">{t('search.kcalUnit')}</span>
          <Flame aria-hidden className="size-[0.75em] shrink-0 stroke-3" />
        </span>
        <span>{t('search.macros', eaten)}</span>
      </span>
    )
  }

  const { macros } = target
  const macroArgs = macros && {
    protein: eaten.protein,
    proteinTarget: macros.protein,
    fat: eaten.fat,
    fatTarget: macros.fat,
    carbs: eaten.carbs,
    carbsTarget: macros.carbs,
  }
  return (
    // Too long for a narrow phone on one line: the macros wrap under the calories, smaller.
    <span className={`flex flex-wrap items-center justify-center gap-x-3 ${className ?? ''}`}>
      {/* "1450 / 2481" alone doesn't say which is the goal: screen readers get a sentence. */}
      <span className="sr-only">
        {t('foodLog.target.kcal', { eaten: eaten.kcal, target: target.kcal })}
        {macroArgs ? ` ${t('foodLog.target.macros', macroArgs)}` : ` ${t('foodLog.target.macrosNoGoal', eaten)}`}
      </span>
      <span aria-hidden className="inline-flex items-center gap-0.5 tabular-nums">
        {t('foodLog.target.ofGoal', { eaten: eaten.kcal, target: target.kcal })}
        <Flame className="size-[0.75em] shrink-0 stroke-3" />
      </span>
      <span aria-hidden className="text-xs tabular-nums">
        {macroArgs ? t('foodLog.target.macrosShort', macroArgs) : t('search.macros', eaten)}
      </span>
    </span>
  )
}
