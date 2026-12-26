import { ChartPie, Flame, SlidersHorizontal } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import MenuRow from './MenuRow'

/**
 * Quiz rows, for a Section card. `fromApp`: the quiz's cross comes back here.
 * Without a plan: one row to every quiz in a row, which makes one. With a plan: each quiz alone,
 * to change its part. `friend`: the quizzes for someone else (see QuizzPage).
 */
export default function QuizLinks({ hasPlan, friend = false }: { hasPlan: boolean; friend?: boolean }) {
  const { t } = useTranslation()
  const to = (path: string) => (friend ? `${path}?for=friend` : path)
  return (
    <>
      <MenuRow
        icon={Flame}
        label={friend ? t('account.friendQuiz') : t('track.calorieGoalQuiz')}
        to={to(hasPlan ? '/quizz/calorie-goal' : '/quizz/plan')}
        state={{ fromApp: true }}
      />
      {hasPlan && (
        <>
          <MenuRow
            icon={SlidersHorizontal}
            label={friend ? t('account.friendRefineQuiz') : t('track.refineGoalQuiz')}
            to={to('/quizz/refine-goal')}
            state={{ fromApp: true }}
          />
          <MenuRow icon={ChartPie} label={friend ? t('account.friendMacrosQuiz') : t('track.macrosQuiz')} to={to('/quizz/macros')} state={{ fromApp: true }} />
        </>
      )}
    </>
  )
}
