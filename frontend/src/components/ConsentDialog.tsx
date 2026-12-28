import { useState } from 'react'
import { Trans, useTranslation } from 'react-i18next'
import { Dialog, Heading } from 'react-aria-components'
import { giveConsent } from '../lib/auth'
import { useOnline } from '../lib/useOnline'
import { Button } from './Buttons'
import CenteredModal from './CenteredModal'
import Dot from './Dot'

type ConsentDialogProps = {
  isOpen: boolean
  /** Refused or dismissed: nothing is saved. */
  onClose: () => void
  /** The server has the agreement: go on saving. */
  onAgreed: () => void
  /** Why it's asked now. Defaults to the calorie goal's reason. */
  body?: string
}

/**
 * The current consent text, for a user who agreed to an older one at sign-in: it didn't name
 * the data of a calorie plan, or AI estimates. Needs the network, since the server keeps the proof.
 */
export default function ConsentDialog({ isOpen, onClose, onAgreed, body }: ConsentDialogProps) {
  const { t } = useTranslation()
  const online = useOnline()
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)

  async function agree() {
    setBusy(true)
    setFailed(false)
    const error = await giveConsent()
    setBusy(false)
    if (error) setFailed(true)
    else onAgreed()
  }

  return (
    <CenteredModal isOpen={isOpen} onOpenChange={(open) => !open && onClose()}>
      <Dialog role="alertdialog" className="flex flex-col gap-4 outline-none">
        <Heading slot="title" className="font-display text-2xl font-semibold tracking-[-0.03em]">
          {t('consent.title')}
          <Dot />
        </Heading>
        <p className="text-sm text-ink-2">{body ?? t('consent.body')}</p>
        <p className="text-sm">
          <Trans
            i18nKey="login.consent"
            components={{
              // A new tab: leaving this page would lose the quiz's answers, or the photos.
              policy: <a href="/legal" target="_blank" rel="noopener" className="text-accent underline" />,
            }}
          />
        </p>
        {!online && <p className="rounded-xl bg-alert-soft px-3 py-2 text-sm text-alert">{t('consent.offline')}</p>}
        {failed && (
          <p role="alert" className="rounded-xl bg-alert-soft px-3 py-2 text-sm text-alert">
            {t('consent.failed')}
          </p>
        )}
        <div className="flex gap-3">
          <Button variant="secondary" className="flex-1 py-2!" onPress={onClose} autoFocus>
            {t('consent.refuse')}
          </Button>
          <Button className="flex-1" isDisabled={busy || !online} onPress={() => void agree()}>
            {busy ? t('consent.agreeing') : t('consent.agree')}
          </Button>
        </div>
      </Dialog>
    </CenteredModal>
  )
}
