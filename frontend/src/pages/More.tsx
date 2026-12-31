import { useMemo, useState } from 'react'
import { Download, ExternalLink, Heart, LifeBuoy, LogOut, RotateCcw, Scale, Trash2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Dialog, DialogTrigger, Heading } from 'react-aria-components'
import { AI_SUPPORTER_DAILY_CAP } from '@scale/shared'
import { useAiQuota } from '../lib/aiQuota'
import { deleteAccount, logout, useMe } from '../lib/auth'
import { setFriendPlan, useFriendPlan } from '../lib/friendPlan'
import { computeToday, planOn, usePlans } from '../lib/plans'
import { readUserData } from '../lib/localData'
import { todayLocal } from '../lib/logTime'
import { syncAll } from '../lib/sync'
import { useOnline } from '../lib/useOnline'
import { Button } from '../components/Buttons'
import CenteredModal from '../components/CenteredModal'
import DataSources from '../components/DataSources'
import MenuRow from '../components/MenuRow'
import PlanFigures from '../components/PlanFigures'
import QuizLinks from '../components/QuizLinks'
import Section from '../components/Section'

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

/**
 * The user's own quizzes, like Track's: without a goal, only the calorie goal quiz that makes one.
 * Nothing while the plans are read (a few ms); Track shows the error if they can't be.
 */
function ForYouSection() {
  const { t } = useTranslation()
  const plans = usePlans()
  if (plans.status !== 'ready') return null
  return (
    <Section title={t('account.forYouHeading')}>
      {/* One item of the card: no divider between the rows. */}
      <div className="flex flex-col gap-3">
        <QuizLinks hasPlan={planOn(plans.plans, todayLocal()) !== null} />
        <MenuRow icon={LifeBuoy} label={t('account.tips')} to="/tips" state={{ fromApp: true }} />
      </div>
    </Section>
  )
}

/**
 * The quizzes for someone else, like Track's "Your plan": their plan so far, then each quiz to
 * take or take again for them. Never saved: the plan lives in memory (friendPlan.ts).
 */
function FriendSection() {
  const { t } = useTranslation()
  const plan = useFriendPlan()
  const result = useMemo(() => (plan ? computeToday(plan) : null), [plan])
  return (
    <Section title={t('account.friendHeading')}>
      {plan && result && (
        <div className="flex flex-col gap-2">
          <PlanFigures plan={plan} result={result} withKcal />
          <p className="text-xs text-ink-2">{t('account.friendHint')}</p>
        </div>
      )}
      {/* One item of the card: no divider between the rows. */}
      <div className="flex flex-col gap-3">
        <QuizLinks hasPlan={plan !== null} friend />
        {plan && <MenuRow icon={RotateCcw} label={t('account.friendClear')} onPress={() => setFriendPlan(null)} />}
      </div>
    </Section>
  )
}

/**
 * Always shown. Supporters are thanked, with until when. Others see what supporting brings and,
 * once the Tipeee page is set up (SUPPORT_URL on the server) and read (online), the link to it.
 */
function SupportSection() {
  const { t, i18n } = useTranslation()
  const me = useMe()
  const { quota } = useAiQuota()
  const until = quota?.supporter && quota.supporterUntil ? new Date(quota.supporterUntil) : null

  if (quota?.supporter) {
    return (
      <Section title={t('support.heading')}>
        <div className="flex items-start gap-3">
          <Heart aria-hidden className="size-5 shrink-0 fill-accent text-accent" />
          <div className="flex flex-col gap-1">
            <p className="font-semibold">{t('support.thanks')}</p>
            {until && <p className="text-sm text-ink-2">{t('support.until', { date: until.toLocaleDateString(i18n.language, { dateStyle: 'long' }) })}</p>}
            <p className="text-xs text-ink-2">{t('support.renewHint')}</p>
            <p className="text-xs text-ink-2">{t('support.fairUse', { cap: AI_SUPPORTER_DAILY_CAP })}</p>
          </div>
        </div>
      </Section>
    )
  }

  return (
    <Section title={t('support.heading')}>
      <div className="flex flex-col gap-1">
        <p className="font-semibold">{t('support.title')}</p>
        <p className="text-sm text-ink-2">{t('support.body')}</p>
      </div>
      {quota?.supportUrl && (
        <div className="flex flex-col gap-1">
          <a
            href={quota.supportUrl}
            target="_blank"
            rel="noreferrer"
            className="-mx-1 flex w-full items-center gap-3 rounded-sm px-1 py-1 outline-none transition duration-150 focus-visible:outline-2 focus-visible:outline-accent active:opacity-70"
          >
            <Heart aria-hidden className="size-5 shrink-0 fill-accent text-accent" />
            <span className="flex-1">{t('support.cta')}</span>
            <ExternalLink aria-hidden className="size-5 shrink-0 text-ink-2" />
          </a>
          <p className="pl-8 text-xs text-ink-2">{t('support.emailHint', { email: me.email })}</p>
        </div>
      )}
      <p className="text-xs text-ink-2">{t('support.fairUse', { cap: AI_SUPPORTER_DAILY_CAP })}</p>
    </Section>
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

      <FriendSection />
      <ForYouSection />
      <SupportSection />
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
