import { useEffect } from 'react'
import { ChevronLeft } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useLocation, useNavigate } from 'react-router'
import { CircleButton } from '../components/Buttons'
import Dot from '../components/Dot'

/**
 * Tips to keep a goal on track: what to eat when meals don't fill you up, why walk more when the
 * weight stalls, when to rest more. Reached from More and from "How you're doing". Empty for now.
 * The arrow goes back where the user came from, like Legal.
 */
export default function Tips() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const location = useLocation()

  useEffect(() => {
    document.title = t('tips.title')
  }, [t])

  function back() {
    const fromApp = (location.state as { fromApp?: boolean } | null)?.fromApp
    if (fromApp) void navigate(-1)
    else void navigate('/track', { replace: true })
  }

  return (
    <main className="flex flex-1 flex-col gap-6 px-page pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))]">
      <header className="flex items-center gap-2">
        <CircleButton variant="ghost" icon={ChevronLeft} label={t('tips.back')} onPress={back} className="-ml-2.5" />
        <h1 className="font-display text-2xl font-semibold tracking-[-0.04em]">
          {t('tips.title')}
          <Dot />
        </h1>
      </header>
      <p className="text-ink-2">{t('tips.intro')}</p>
    </main>
  )
}
