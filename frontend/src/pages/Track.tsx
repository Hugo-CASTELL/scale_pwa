import { useTranslation } from 'react-i18next'
import QuizLinks from '../components/QuizLinks'
import Section from '../components/Section'
import WeightGraph from '../components/WeightGraph'

export default function Track() {
  const { t } = useTranslation()
  return (
    <main className="flex flex-1 flex-col gap-6 px-page py-6">
      <Section title={t('track.planHeading')}>
        <QuizLinks />
      </Section>
      <Section title={t('track.graphsHeading')} card={false}>
        <WeightGraph />
      </Section>
    </main>
  )
}
