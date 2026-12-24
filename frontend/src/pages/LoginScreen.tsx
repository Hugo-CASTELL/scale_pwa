import { useEffect, useState, type FormEvent } from 'react'
import { Trans, useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { requestCode, verifyCode, type AuthError } from '../lib/auth'
import { useOnline } from '../lib/useOnline'
import { Button } from '../components/Buttons'
import TextInput from '../components/TextInput'
import Dot from '../components/Dot'

const RESEND_AFTER_S = 60

export function LoginScreen() {
  const { t } = useTranslation()
  const online = useOnline()
  const [step, setStep] = useState<'email' | 'code'>('email')
  const [email, setEmail] = useState('')
  // Required to sign in: the policy, and storing health data (GDPR art. 9). Sent with the code.
  const [consent, setConsent] = useState(false)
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
      <h1 className="font-display text-4xl font-semibold tracking-[-0.045em]">
        {t('login.title')}
        <Dot />
      </h1>

      {!online && (
        <p className="rounded-xl bg-alert-soft p-3 text-alert">{t('login.errors.offline')}</p>
      )}

      {step === 'email' ? (
        <form onSubmit={submitEmail} className="flex flex-col gap-3">
          <label htmlFor="email">{t('login.emailLabel')}</label>
          <TextInput
            id="email"
            type="email"
            autoComplete="email"
            required
            value={email}
            placeholder={t('login.emailPlaceholder')}
            onChange={(e) => setEmail(e.target.value)}
          />
          <label className="flex items-start gap-3 text-sm">
            <input
              type="checkbox"
              required
              checked={consent}
              onChange={(e) => setConsent(e.target.checked)}
              className="mt-0.5 size-5 shrink-0 accent-accent"
            />
            <span>
              <Trans
                // Not <link>: i18next takes it for the empty HTML element and drops its text.
                i18nKey="login.consent"
                components={{
                  policy: <Link to="/legal" state={{ fromApp: true }} className="text-accent underline" />,
                }}
              />
            </span>
          </label>
          <Button type="submit" className="w-full" isDisabled={busy || !online || !email || !consent}>
            {busy ? t('login.sending') : t('login.sendCode')}
          </Button>
        </form>
      ) : (
        <form onSubmit={submitCode} className="flex flex-col gap-3">
          <label htmlFor="code">
            <Trans i18nKey="login.codeSentTo" values={{ email }} components={{ strong: <strong /> }} />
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
          <Button type="submit" className="w-full" isDisabled={busy || !online || code.length !== 6}>
            {busy ? t('login.checking') : t('login.submit')}
          </Button>
          <div className="flex justify-between text-sm">
            <Button variant="link" onPress={() => setStep('email')}>
              {t('login.changeEmail')}
            </Button>
            <Button
              variant="link"
              isDisabled={resendIn > 0 || busy || !online}
              onPress={() => void sendCode()}
            >
              {resendIn > 0 ? t('login.resendIn', { seconds: resendIn }) : t('login.resendCode')}
            </Button>
          </div>
        </form>
      )}

      {error && error !== 'offline' && <p className="text-alert">{t(`login.errors.${error}`)}</p>}
    </main>
  )
}
