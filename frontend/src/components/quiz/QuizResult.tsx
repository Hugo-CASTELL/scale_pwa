import { useTranslation } from 'react-i18next'
import type { PlanData, PlanResult } from '@scale/shared'
import { Button } from '../Buttons'
import Dot from '../Dot'
import PlanFigures from '../PlanFigures'

type QuizResultProps = {
  plan: PlanData
  result: PlanResult
  /** The target in force before, when there was a plan. */
  previousKcal: number | null
  saving: boolean
  /** For a friend: never saved, the button only leaves. */
  friend: boolean
  saveFailed: boolean
  /** Saves, then leaves. */
  onSave: () => void
  onDone: () => void
}

/** Why the result differs from what was asked: one sentence each. */
function useNotes(result: PlanResult): string[] {
  const { t } = useTranslation()
  const notes: string[] = []
  if (result.limited === 'cap') notes.push(t('quizResult.limited.cap'))
  if (result.limited === 'floor') notes.push(t('quizResult.limited.floor', { kcal: result.kcal }))
  if (result.limited === 'underweight') notes.push(t('quizResult.limited.underweight'))
  if (result.warnings.proteinCapped) notes.push(t('quizResult.warnings.proteinCapped'))
  if (result.warnings.fatTrimmed) notes.push(t('quizResult.warnings.fatTrimmed'))
  if (result.warnings.lowFat) notes.push(t('quizResult.warnings.lowFat'))
  return notes
}

/** The plan the quizzes led to: the daily calories and how they were found, then save it. */
export default function QuizResult(props: QuizResultProps) {
  const { plan, result, previousKcal, saving, friend, saveFailed, onSave, onDone } = props
  const { t } = useTranslation()
  const notes = useNotes(result)

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4">
      <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-page">
        <div className="mt-auto flex flex-col gap-1">
          <h2 className="font-display text-2xl font-semibold tracking-[-0.03em]">
            {friend ? t('quizResult.titleFriend') : t('quizResult.title')}
            <Dot />
          </h2>
          <p className="flex items-baseline gap-2">
            <span className="font-display text-6xl font-semibold tracking-[-0.04em] tabular-nums">{result.kcal}</span>
            <span className="text-ink-2">{t('quizResult.kcalPerDay')}</span>
          </p>
          {previousKcal !== null && (
            <p className="text-sm text-ink-2">{t('quizResult.previous', { previous: previousKcal, kcal: result.kcal })}</p>
          )}
        </div>

        <PlanFigures plan={plan} result={result} className="rounded-2xl bg-field p-4" />

        {notes.length > 0 && (
          <ul className="flex flex-col gap-2 text-sm">
            {notes.map((note) => (
              <li key={note} className="rounded-xl bg-accent-soft p-3">
                {note}
              </li>
            ))}
          </ul>
        )}
        <p className="mb-auto text-xs text-ink-2">{t('quizResult.disclaimer')}</p>
      </div>

      <div className="flex shrink-0 flex-col gap-3 px-page">
        {saveFailed && (
          <p role="alert" className="rounded-xl bg-alert-soft p-3 text-sm text-alert">
            {t('quiz.saveFailed')}
          </p>
        )}
        {friend ? (
          <Button className="w-full" onPress={onDone}>
            {t('quizResult.done')}
          </Button>
        ) : (
          <Button className="w-full" isDisabled={saving} onPress={onSave}>
            {saving ? t('quizResult.saving') : t('quizResult.use')}
          </Button>
        )}
      </div>
    </div>
  )
}
