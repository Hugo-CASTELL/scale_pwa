import { useState, type ReactNode } from 'react'
import { ChevronRight } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Dialog, DialogTrigger, Heading } from 'react-aria-components'
import { Link } from 'react-router'
import { deleteAccount, logout, useMe } from '../lib/auth'
import { readUserData } from '../lib/localData'
import { todayLocal } from '../lib/logTime'
import { syncAll } from '../lib/sync'
import { useOnline } from '../lib/useOnline'
import { Button } from '../components/Buttons'
import CenteredModal from '../components/CenteredModal'
import DataSources from '../components/DataSources'
import Dot from '../components/Dot'

function Section({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-4 rounded-2xl border border-line p-4">
      {title && (
        <h2 className="font-display text-xl font-semibold tracking-[-0.03em]">
          {title}
          <Dot />
        </h2>
      )}
      {children}
    </section>
  )
}

/**
 * Saves the export as a file. On phones, the share sheet ("Save to Files", send it…): an
 * installed iOS app can't download. Elsewhere, a plain download.
 */
async function saveFile(file: File) {
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] })
    } catch (error) {
      if (!(error instanceof DOMException && error.name === 'AbortError')) throw error // Not when the sheet is closed.
    }
    return
  }
  const url = URL.createObjectURL(file)
  const link = document.createElement('a')
  link.href = url
  link.download = file.name
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/** GDPR portability: everything the user logged, as JSON, made on the device (works offline). */
function ExportButton() {
  const { t } = useTranslation()
  const me = useMe()
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)

  async function exportData() {
    setBusy(true)
    setFailed(false)
    try {
      // Brings in what other devices logged, if online. Never rejects.
      await syncAll()
      const data = await readUserData(me.id, me.email)
      const file = new File([JSON.stringify(data, null, 2)], `scale-export-${todayLocal()}.json`, {
        type: 'application/json',
      })
      await saveFile(file)
    } catch (error) {
      console.warn('[more] export failed', error)
      setFailed(true)
    }
    setBusy(false)
  }

  return (
    <div className="flex flex-col gap-1">
      <Button variant="secondary" className="w-full py-2!" isDisabled={busy} onPress={() => void exportData()}>
        {busy ? t('account.exporting') : t('account.export')}
      </Button>
      <p className="text-xs text-ink-2">{t('account.exportHint')}</p>
      {failed && (
        <p role="alert" className="text-sm text-alert">
          {t('account.exportFailed')}
        </p>
      )}
    </div>
  )
}

function DeleteAccountForm({ close }: { close: () => void }) {
  const { t } = useTranslation()
  const online = useOnline()
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)

  async function confirm() {
    setBusy(true)
    setFailed(false)
    try {
      // Signs out once done: the app goes to the sign-in screen, and this dialog with it.
      await deleteAccount()
    } catch (error) {
      console.warn('[more] account deletion failed', error)
      setFailed(true)
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <Heading slot="title" className="font-display text-2xl font-semibold tracking-[-0.03em]">
        {t('account.deleteTitle')}
      </Heading>
      <p className="text-sm">{t('account.deleteBody')}</p>
      {!online && <p className="rounded-xl bg-alert-soft px-3 py-2 text-sm text-alert">{t('account.deleteOffline')}</p>}
      {failed && (
        <p role="alert" className="rounded-xl bg-alert-soft px-3 py-2 text-sm text-alert">
          {t('account.deleteFailed')}
        </p>
      )}
      <div className="flex gap-3">
        <Button variant="secondary" className="flex-1 py-2!" onPress={close} autoFocus>
          {t('account.cancel')}
        </Button>
        <Button variant="danger" className="flex-1" isDisabled={busy || !online} onPress={() => void confirm()}>
          {busy ? t('account.deleting') : t('account.deleteConfirm')}
        </Button>
      </div>
    </div>
  )
}

export default function More() {
  const { t } = useTranslation()
  const me = useMe()

  return (
    <main className="flex flex-1 flex-col gap-6 px-page py-6">
      <Section>
        <div className="min-w-0">
          <p className="text-sm text-ink-2">{t('account.signedInAs')}</p>
          <p className="truncate font-semibold">{me.email}</p>
        </div>
        {/* Works offline too: the server is told on the next connection (auth.ts). */}
        <Button variant="secondary" className="w-full py-2!" onPress={() => void logout()}>
          {t('account.signOut')}
        </Button>
      </Section>

      <Section title={t('account.dataHeading')}>
        <ExportButton />
        <div className="flex flex-col gap-1">
          <DialogTrigger>
            <Button variant="secondary" className="w-full py-2! text-alert">
              {t('account.delete')}
            </Button>
            <CenteredModal>
              <Dialog role="alertdialog" className="outline-none">
                {({ close }) => <DeleteAccountForm close={close} />}
              </Dialog>
            </CenteredModal>
          </DialogTrigger>
          <p className="text-xs text-ink-2">{t('account.deleteHint')}</p>
        </div>
      </Section>

      <Section title={t('account.aboutHeading')}>
        <DataSources className="text-sm text-ink-2" />
        <Link
          to="/legal"
          state={{ fromApp: true }}
          className="-mx-1 flex items-center justify-between rounded-sm px-1 py-1 outline-none focus-visible:outline-2 focus-visible:outline-accent"
        >
          {t('account.legal')}
          <ChevronRight aria-hidden className="size-5 text-ink-2" />
        </Link>
      </Section>
    </main>
  )
}
