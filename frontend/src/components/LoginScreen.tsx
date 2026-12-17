import { useEffect, useState, type FormEvent } from 'react'
import { requestCode, verifyCode, type AuthError } from '../lib/auth'
import { useOnline } from '../lib/useOnline'

const RESEND_AFTER_S = 60

const messages: Record<AuthError, string> = {
  invalid_code: 'That code is wrong or has expired.',
  rate_limited: 'Too many attempts. Wait a minute and try again.',
  offline: "You're offline. Connect to the internet to sign in.",
  unknown: 'Something went wrong. Try again.',
}

export function LoginScreen() {
  const online = useOnline()
  const [step, setStep] = useState<'email' | 'code'>('email')
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [error, setError] = useState<AuthError | null>(null)
  const [busy, setBusy] = useState(false)
  const [resendIn, setResendIn] = useState(0)

  useEffect(() => {
    if (resendIn <= 0) return
    const t = setTimeout(() => setResendIn((s) => s - 1), 1000)
    return () => clearTimeout(t)
  }, [resendIn])

  async function sendCode() {
    setBusy(true)
    setError(null)
    const err = await requestCode(email)
    setBusy(false)
    if (err) return setError(err)
    setStep('code')
    setCode('')
    setResendIn(RESEND_AFTER_S)
  }

  async function submitEmail(e: FormEvent) {
    e.preventDefault()
    await sendCode()
  }

  async function submitCode(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    const err = await verifyCode(email, code)
    setBusy(false)
    if (err) setError(err)
  }

  const input = 'w-full rounded-lg border border-gray-300 px-3 py-2 text-lg'
  const button = 'w-full rounded-lg bg-blue-600 px-3 py-2 font-semibold text-white disabled:opacity-50'

  return (
    <main className="mx-auto flex min-h-svh max-w-sm flex-col justify-center gap-6 p-6">
      <h1 className="text-3xl font-bold">Sign in</h1>

      {!online && (
        <p className="rounded-lg bg-amber-100 p-3 text-amber-900">{messages.offline}</p>
      )}

      {step === 'email' ? (
        <form onSubmit={submitEmail} className="flex flex-col gap-3">
          <label htmlFor="email">We'll email you a 6-digit code.</label>
          <input
            id="email"
            className={input}
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <button className={button} disabled={busy || !online}>
            {busy ? 'Sending…' : 'Send code'}
          </button>
        </form>
      ) : (
        <form onSubmit={submitCode} className="flex flex-col gap-3">
          <label htmlFor="code">
            Enter the code sent to <strong>{email}</strong>.
          </label>
          <input
            id="code"
            className={`${input} text-center tracking-[0.5em]`}
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="\d{6}"
            maxLength={6}
            required
            autoFocus
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
          />
          <button className={button} disabled={busy || !online || code.length !== 6}>
            {busy ? 'Checking…' : 'Sign in'}
          </button>
          <div className="flex justify-between text-sm">
            <button type="button" className="text-blue-600" onClick={() => setStep('email')}>
              Change email
            </button>
            <button
              type="button"
              className="text-blue-600 disabled:text-gray-400"
              disabled={resendIn > 0 || busy || !online}
              onClick={() => void sendCode()}
            >
              {resendIn > 0 ? `Resend in ${resendIn}s` : 'Resend code'}
            </button>
          </div>
        </form>
      )}

      {error && error !== 'offline' && <p className="text-red-600">{messages[error]}</p>}
    </main>
  )
}
