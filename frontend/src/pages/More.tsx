import { useState, type ReactNode } from 'react'
import { ChevronRight, Download, LogOut, Scale, Trash2, type LucideIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button as AriaButton, Dialog, DialogTrigger, Heading } from 'react-aria-components'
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
    <section>
      {title && (
        <h2 className="font-display text-xl font-semibold tracking-[-0.03em] mb-2">
          {title}
          <Dot />
        </h2>
      )}
      <div className="flex flex-col gap-4 rounded-2xl bg-field p-4 *:not-last:border-b *:not-last:border-line *:not-last:pb-4">
      {children}
      </div>
    </section>
  )
}

type MenuRowProps = {
  icon: LucideIcon
  label: string
  tone?: 'default' | 'danger'
} & (
  | { to: string; state?: unknown; onPress?: never; isDisabled?: never }
  | { to?: never; state?: never; onPress?: () => void; isDisabled?: boolean }
)

const rowClass = '-mx-1 flex w-full items-center gap-3 rounded-sm px-1 py-1 text-left outline-none transition duration-150'

/** Settings row: icon, label, then a chevron when it opens a page (nothing for an action). */
function MenuRow({ icon: Icon, label, tone = 'default', to, state, onPress, isDisabled }: MenuRowProps) {
  const danger = tone === 'danger'
  const inner = (
    <>
      <Icon aria-hidden className={`size-5 shrink-0 ${danger ? 'text-alert' : 'text-ink-2'}`} />
      <span className={`flex-1 ${danger ? 'text-alert' : ''}`}>{label}</span>
      {to && <ChevronRight aria-hidden className="size-5 shrink-0 text-ink-2" />}
    </>
  )

  if (to) {
    return (
      <Link
        to={to}
        state={state}
        className={`${rowClass} focus-visible:outline-2 focus-visible:outline-accent active:opacity-70`}
      >
        {inner}
      </Link>
    )
  }
  return (
    <AriaButton
      onPress={onPress}
      isDisabled={isDisabled}
      className={`${rowClass} data-[focus-visible]:outline-2 data-[focus-visible]:outline-accent data-[pressed]:opacity-70 data-[disabled]:opacity-50`}
    >
      {inner}
    </AriaButton>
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
      <MenuRow
        icon={Download}
        label={busy ? t('account.exporting') : t('account.export')}
        isDisabled={busy}
        onPress={() => void exportData()}
      />
      <p className="pl-8 text-xs text-ink-2">{t('account.exportHint')}</p>
      {failed && (
        <p role="alert" className="pl-8 text-sm text-alert">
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
      <div className="flex items-center gap-4">
        <div className="h-12 w-12 shrink-0 rounded-full bg-field flex items-center justify-center font-display text-lg text-ink-2">
          <p className="font-extrabold">{me.email.substring(0, 2).toUpperCase()}</p>
        </div>
        <div className="min-w-0">
          <p className="text-sm text-ink-2">{t('account.signedInAs')}</p>
          <p className="truncate font-semibold">{me.email}</p>
        </div>
      </div>

      <Section title={t('account.accountHeading')}>
        {/* Works offline too: the server is told on the next connection (auth.ts). */}
        <MenuRow icon={LogOut} label={t('account.signOut')} onPress={() => void logout()} />
      </Section>

      <Section title={t('account.dataHeading')}>
        <ExportButton />
        <div className="flex flex-col gap-1">
          <DialogTrigger>
            <MenuRow icon={Trash2} label={t('account.delete')} tone="danger" />
            <CenteredModal>
              <Dialog role="alertdialog" className="outline-none">
                {({ close }) => <DeleteAccountForm close={close} />}
              </Dialog>
            </CenteredModal>
          </DialogTrigger>
          <p className="pl-8 text-xs text-ink-2">{t('account.deleteHint')}</p>
        </div>
      </Section>

      <Section title={t('account.aboutHeading')}>
        <DataSources className="text-sm text-ink-2" />
        <MenuRow icon={Scale} label={t('account.legal')} to="/legal" state={{ fromApp: true }} />
      </Section>
    </main>
  )
}
