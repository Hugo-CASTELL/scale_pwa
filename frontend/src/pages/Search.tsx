import { useEffect } from 'react'
import { X } from 'lucide-react'
import { Button } from 'react-aria-components'
import { useTranslation } from 'react-i18next'
import { useLocation, useNavigate } from 'react-router'

/** Full-screen search, opened from the footer. No Header or Footer: the cross goes back. */
export default function Search() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const location = useLocation()

  useEffect(() => {
    document.title = t('search.title')
  }, [t])

  function close() {
    // Opened by URL or after signing in: there is no app page to go back to.
    const fromApp = (location.state as { fromApp?: boolean } | null)?.fromApp
    if (fromApp) void navigate(-1)
    else void navigate('/food-log', { replace: true })
  }

  return (
    <main className="flex flex-1 flex-col px-page pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))]">
      <h1 className="sr-only">{t('search.title')}</h1>
      <Button
        aria-label={t('search.close')}
        onPress={close}
        className="-mr-2.5 flex size-11 items-center justify-center self-end rounded-full outline-none transition duration-150 data-[hovered]:bg-field data-[focus-visible]:outline-2 data-[focus-visible]:outline-accent"
      >
        <X className="size-6" aria-hidden />
      </Button>
    </main>
  )
}
