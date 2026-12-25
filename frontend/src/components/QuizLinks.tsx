import { ChartPie, Flame, SlidersHorizontal } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import MenuRow from './MenuRow'

/** A row to each quiz, for a Section card. `fromApp`: the quiz's cross comes back here. */
export default function QuizLinks() {
  const { t } = useTranslation()
  return (
    <>
      <MenuRow icon={Flame} label={t('track.calorieGoalQuiz')} to="/quizz/calorie-goal" state={{ fromApp: true }} />
      <MenuRow icon={SlidersHorizontal} label={t('track.refineGoalQuiz')} to="/quizz/refine-goal" state={{ fromApp: true }} />
      <MenuRow icon={ChartPie} label={t('track.macrosQuiz')} to="/quizz/macros" state={{ fromApp: true }} />
    </>
  )
}
