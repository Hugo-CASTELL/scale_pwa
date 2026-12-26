import { useTranslation } from 'react-i18next'
import type { TFunction } from 'i18next'
import { kgToLb, type PlanData, type PlanResult } from '@scale/shared'

/** "−0.4 kg a week", in the plan's unit. */
function paceLabel(t: TFunction, plan: PlanData, ratePct: number): string {
  if (ratePct === 0) return t('quizResult.paceKeep')
  const kg = Math.abs(ratePct / 100) * plan.weightKg
  const imperial = plan.unit === 'imperial'
  const value = Math.round((imperial ? kgToLb(kg) : kg) * 100) / 100
  const unit = imperial ? t('quizzes.units.lb') : t('quizzes.units.kg')
  return ratePct < 0 ? t('quizResult.paceLose', { value, unit }) : t('quizResult.paceGain', { value, unit })
}

type PlanFiguresProps = {
  plan: PlanData
  result: PlanResult
  /** Also the daily calories, first: where they aren't already shown large. */
  withKcal?: boolean
  className?: string
}

/** How a plan's calories were found, and its macros: a list of label and value. */
export default function PlanFigures({ plan, result, withKcal = false, className }: PlanFiguresProps) {
  const { t } = useTranslation()
  const rows: [string, string][] = []
  if (withKcal) rows.push([t('quizResult.goal'), t('quizResult.kcal', { value: result.kcal })])
  // Set by hand: what the quizzes alone gave, to compare.
  if (result.computedKcal !== null) rows.push([t('quizResult.computedGoal'), t('quizResult.kcal', { value: result.computedKcal })])
  if (result.macros) {
    rows.push(
      [t('quizResult.protein'), t('quizResult.grams', { value: result.macros.protein })],
      [t('quizResult.fat'), t('quizResult.grams', { value: result.macros.fat })],
      [t('quizResult.carbs'), t('quizResult.grams', { value: result.macros.carbs })],
    )
  }
  rows.push(
    [t('quizResult.maintenance'), t('quizResult.kcal', { value: result.maintenance })],
    [t('quizResult.pace'), paceLabel(t, plan, result.ratePct)],
  )

  return (
    <dl className={`grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm ${className ?? ''}`}>
      {rows.map(([label, value]) => (
        <div key={label} className="contents">
          <dt className="text-ink-2">{label}</dt>
          <dd className="text-right tabular-nums">{value}</dd>
        </div>
      ))}
    </dl>
  )
}
