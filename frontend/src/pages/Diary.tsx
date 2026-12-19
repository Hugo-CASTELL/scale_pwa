import { logout, useMe } from '../lib/auth'
import { useOnline } from '../lib/useOnline'
import Button from '../components/Button'

export default function Diary() {
  const me = useMe()
  const online = useOnline()

  return (
    <main className="mx-auto flex min-h-svh max-w-sm flex-col gap-6 p-6">
      <header className="flex items-center justify-between">
        <div>
          <p className="text-sm text-ink-2">Signed in as</p>
          <p className="font-semibold">{me.email}</p>
        </div>
        <Button variant="secondary" onPress={() => void logout()}>
          Sign out
        </Button>
      </header>
      {!online && (
        <p className="rounded-lg bg-alert-soft p-3 text-alert">
          You're offline. You stay signed in.
        </p>
      )}
    </main>
    )
}
