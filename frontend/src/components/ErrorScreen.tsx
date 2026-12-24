import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { useRouteError } from 'react-router'
import { Button } from './Buttons'
import Dot from './Dot'

/**
 * Shown instead of the page when it throws while rendering: without it, the app would be a
 * blank screen. Data is safe on the device (IndexedDB), so reloading is the way out.
 */
export default function ErrorScreen() {
  const { t } = useTranslation()
  const error = useRouteError()

  useEffect(() => {
    console.error('[app] page crashed', error)
  }, [error])

  return (
    <main className="mx-auto flex min-h-svh w-full max-w-sm flex-col justify-center gap-4 px-page">
      <h1 className="font-display text-3xl font-semibold tracking-[-0.04em]">
        {t('error.title')}
        <Dot />
      </h1>
      <p className="text-ink-2">{t('error.body')}</p>
      <Button className="w-full" onPress={() => window.location.reload()}>
        {t('error.reload')}
      </Button>
    </main>
  )
}
