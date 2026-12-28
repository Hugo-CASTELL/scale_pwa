import { HeartHandshake } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { AI_ALLOWANCES, aiQuotaResetsAt, type AiKind, type AiQuotaScope } from '@scale/shared'
import { formatReset, type ReadQuota } from '../../lib/aiQuota'

type QuotaNoteProps = {
  kind: AiKind
  quota: ReadQuota | null
  /** The limit the last request ran into (402) and when, before the quota is read again. */
  reached: { scope: AiQuotaScope; at: Date } | null
}

/**
 * Under the AI's camera: how many results are left today, or, at a limit, when more come and a
 * link to support Scale (only once the Tipeee page is set up, and not for supporters).
 */
export default function QuotaNote({ kind, quota, reached }: QuotaNoteProps) {
  const { t, i18n } = useTranslation()
  const own = quota?.[kind] ?? null
  const blocked = reached ?? (own?.blockedBy && quota ? { scope: own.blockedBy, at: quota.readAt } : null)

  if (blocked) {
    const blockedBy = blocked.scope
    const at = formatReset(aiQuotaResetsAt(blockedBy, blocked.at), i18n.language, blockedBy === 'day')
    const supportUrl = quota && !quota.supporter ? quota.supportUrl : null
    return (
      <div role="status" className="flex w-full flex-col items-center gap-2 rounded-2xl bg-field px-3 py-3 text-center text-sm">
        <p className="text-ink">{t(`search.quota.reached.${blockedBy}`, { at })}</p>
        {supportUrl && (
          <>
            <p className="text-ink-2">{t('search.quota.supportHint', { count: AI_ALLOWANCES.supporter[kind].day })}</p>
            <a
              href={supportUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 font-semibold text-accent outline-none focus-visible:outline-2 focus-visible:outline-accent"
            >
              <HeartHandshake aria-hidden className="size-4" />
              {t('support.cta')}
            </a>
          </>
        )}
      </div>
    )
  }

  if (!own) return null
  return <p className="text-center text-xs text-ink-2">{t(`search.quota.left.${kind}`, { count: own.left })}</p>
}
