import { LoginScreen } from './components/LoginScreen'
import { logout, useAuth } from './lib/auth'
import { useOnline } from './lib/useOnline'

function App() {
  const auth = useAuth()
  const online = useOnline()

  if (auth.status === 'loading') return null
  if (auth.status === 'signed-out') return <LoginScreen />

  return (
    <main className="mx-auto flex min-h-svh max-w-sm flex-col gap-6 p-6">
      <header className="flex items-center justify-between">
        <div>
          <p className="text-sm text-gray-500">Signed in as</p>
          <p className="font-semibold">{auth.me.email}</p>
        </div>
        <button
          type="button"
          className="rounded-lg border border-gray-300 px-3 py-1"
          onClick={() => void logout()}
        >
          Sign out
        </button>
      </header>
      {!online && (
        <p className="rounded-lg bg-amber-100 p-3 text-amber-900">
          You're offline. You stay signed in.
        </p>
      )}
    </main>
  )
}

export default App
