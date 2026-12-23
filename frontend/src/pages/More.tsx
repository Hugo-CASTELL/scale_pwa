import { useTranslation } from 'react-i18next'
import { logout, useMe } from '../lib/auth'
import { Button } from '../components/Buttons'

export default function More() {
  const { t } = useTranslation()
  const me = useMe()

  return (
    <main className="flex flex-1 flex-col gap-6 px-page py-6">
      <section className="flex flex-col gap-4 rounded-lg border border-line p-4">
        <div className="min-w-0">
          <p className="text-sm text-ink-2">{t('account.signedInAs')}</p>
          <p className="truncate font-semibold">{me.email}</p>
        </div>
        {/* Works offline too: the server is told on the next connection (auth.ts). */}
        <Button variant="secondary" className="w-full py-2!" onPress={() => void logout()}>
          {t('account.signOut')}
        </Button>
      </section>
    </main>
  )
}
