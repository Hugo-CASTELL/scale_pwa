import { useTranslation } from 'react-i18next'
import { logout, useMe } from '../lib/auth'
import { useOnline } from '../lib/useOnline'
import { Button } from '../components/Buttons'

export default function FoodLog() {
  const { t } = useTranslation()
  const me = useMe()
  const online = useOnline()

  return (
    <main className="flex flex-1 flex-col gap-6 px-page py-6">
      <header className="flex items-center justify-between">
        <div>
          <p className="text-sm text-ink-2">{t('account.signedInAs')}</p>
          <p className="font-semibold">{me.email}</p>
        </div>
        <Button variant="secondary" onPress={() => void logout()}>
          {t('account.signOut')}
        </Button>
      </header>
      {!online && (
        <p className="rounded-lg bg-alert-soft p-3 text-alert">
          {t('account.offline')}
        </p>
      )}
    </main>
  )
}
