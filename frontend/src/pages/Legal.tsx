import { useEffect } from 'react'
import { ChevronLeft } from 'lucide-react'
import type { ParseKeys } from 'i18next'
import { useTranslation } from 'react-i18next'
import { useLocation, useNavigate } from 'react-router'
import { CircleButton } from '../components/Buttons'
import DataSources from '../components/DataSources'
import Dot from '../components/Dot'
import { LEGAL } from '../lib/legal'

/** Each section: its heading, then its paragraphs (or list items, with `list`). */
const PRIVACY: { heading: ParseKeys; paragraphs: ParseKeys[]; list?: true }[] = [
  { heading: 'legal.who.heading', paragraphs: ['legal.who.body'] },
  {
    heading: 'legal.what.heading',
    paragraphs: ['legal.what.account', 'legal.what.sessions', 'legal.what.health', 'legal.what.foods', 'legal.what.ai', 'legal.what.codes'],
    list: true,
  },
  { heading: 'legal.why.heading', paragraphs: ['legal.why.body', 'legal.why.basis'] },
  {
    heading: 'legal.where.heading',
    paragraphs: ['legal.where.server', 'legal.where.cloudflare', 'legal.where.resend', 'legal.where.ai', 'legal.where.tipeee', 'legal.where.openFoodFacts', 'legal.where.device'],
    list: true,
  },
  { heading: 'legal.cookies.heading', paragraphs: ['legal.cookies.body'] },
  { heading: 'legal.retention.heading', paragraphs: ['legal.retention.body'] },
  { heading: 'legal.rights.heading', paragraphs: ['legal.rights.body', 'legal.rights.complaint'] },
]

const TERMS: ParseKeys[] = ['legal.terms.asIs', 'legal.terms.notMedical', 'legal.terms.use', 'legal.terms.allowances']

/**
 * Privacy policy and terms of use. Open to everyone: the sign-in screen links here, so it must
 * be readable before signing in. The cross goes back where the visitor came from.
 */
export default function Legal() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const location = useLocation()
  const values = { owner: LEGAL.owner, contact: LEGAL.contact, hosting: LEGAL.hosting }

  useEffect(() => {
    document.title = t('legal.title')
  }, [t])

  function back() {
    const fromApp = (location.state as { fromApp?: boolean } | null)?.fromApp
    if (fromApp) void navigate(-1)
    else void navigate('/', { replace: true })
  }

  return (
    <main className="flex flex-1 flex-col gap-6 px-page pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))]">
      <header className="flex items-center gap-2">
        <CircleButton variant="ghost" icon={ChevronLeft} label={t('legal.back')} onPress={back} className="-ml-2.5" />
        <h1 className="font-display text-2xl font-semibold tracking-[-0.04em]">
          {t('legal.title')}
          <Dot />
        </h1>
      </header>
      <p className="text-sm text-ink-2">{t('legal.updated', { date: LEGAL.updated })}</p>

      <section className="flex flex-col gap-4">
        <h2 className="font-display text-xl font-semibold tracking-[-0.03em]">
          {t('legal.privacy')}
          <Dot />
        </h2>
        {PRIVACY.map(({ heading, paragraphs, list }) => (
          <div key={heading} className="flex flex-col gap-1.5">
            <h3 className="font-semibold">{t(heading)}</h3>
            {list ? (
              <ul className="flex list-disc flex-col gap-1.5 pl-5">
                {paragraphs.map((key) => (
                  <li key={key}>{t(key, values)}</li>
                ))}
              </ul>
            ) : (
              paragraphs.map((key) => <p key={key}>{t(key, values)}</p>)
            )}
          </div>
        ))}
      </section>

      <section className="flex flex-col gap-1.5">
        <h2 className="mb-2.5 font-display text-xl font-semibold tracking-[-0.03em]">
          {t('legal.termsHeading')}
          <Dot />
        </h2>
        <ul className="flex list-disc flex-col gap-1.5 pl-5">
          {TERMS.map((key) => (
            <li key={key}>{t(key)}</li>
          ))}
        </ul>
      </section>

      <section className="flex flex-col gap-1.5">
        <h2 className="mb-2.5 font-display text-xl font-semibold tracking-[-0.03em]">
          {t('legal.sourcesHeading')}
          <Dot />
        </h2>
        <DataSources />
      </section>
    </main>
  )
}
