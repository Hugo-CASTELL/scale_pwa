import { useEffect, useState, type FormEvent } from 'react'
import { requestCode, verifyCode, type AuthError } from '../lib/auth'
import { useOnline } from '../lib/useOnline'
import Button from '../components/Button'
import TextInput from '../components/TextInput'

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


  return (
    <main className="flex flex-1 flex-col justify-center gap-6 px-page pt-[max(1.5rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))]">
      <h1 className="text-3xl font-display font-bold">Sign in</h1>

      {!online && (
        <p className="rounded-lg bg-alert-soft p-3 text-alert">{messages.offline}</p>
      )}

      {step === 'email' ? (
        <form onSubmit={submitEmail} className="flex flex-col gap-3">
          <label htmlFor="email">We'll email you a 6-digit code.</label>
          <TextInput
            id="email"
            type="email"
            autoComplete="email"
            required
            value={email}
            placeholder="Your email address"
            onChange={(e) => setEmail(e.target.value)}
          />
          <Button type="submit" isDisabled={busy || !online || !email}>
            {busy ? 'Sending…' : 'Send code'}
          </Button>
        </form>
      ) : (
        <form onSubmit={submitCode} className="flex flex-col gap-3">
          <label htmlFor="code">
            The code was sent to <strong>{email}</strong>.
          </label>
          <TextInput
            id="code"
            className={`text-center tracking-[0.5em]`}
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="\d{6}"
            maxLength={6}
            required
            autoFocus
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
          />
          <Button type="submit" isDisabled={busy || !online || code.length !== 6}>
            {busy ? 'Checking…' : 'Sign in'}
          </Button>
          <div className="flex justify-between text-sm">
            <Button variant="link" onPress={() => setStep('email')}>
              Change email
            </Button>
            <Button
              variant="link"
              isDisabled={resendIn > 0 || busy || !online}
              onPress={() => void sendCode()}
            >
              {resendIn > 0 ? `Resend in ${resendIn}s` : 'Resend code'}
            </Button>
          </div>
        </form>
      )}

      {error && error !== 'offline' && <p className="text-alert">{messages[error]}</p>}
    </main>
  )
}
