import { Heart, Sparkles } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { AI_SUPPORTER_DAILY_CAP, aiQuotaResetsAt, type AiKind, type AiQuotaScope } from '@scale/shared'
import { formatReset, type ReadQuota } from '../../lib/aiQuota'

type QuotaTagProps = {
  kind: AiKind
  quota: ReadQuota | null
  /** Over the camera's picture, in its top right corner; otherwise in the flow, on the right. */
  overlay?: boolean
  /** Full screen: clears the notch. */
  full?: boolean
}

/**
 * How many results are left today, or thanks for supporters. Hidden until the quota is read.
 */
export default function QuotaTag({ kind, quota, overlay = false, full = false }: QuotaTagProps) {
  const { t } = useTranslation()
  const own = quota?.[kind] ?? null
  if (!quota || !own) return null

  const Icon = quota.supporter ? Heart : Sparkles
  const text = quota.supporter ? t('search.quota.thanks') : t('search.quota.left', { count: own.left })
  const place = overlay
    ? `absolute right-3 z-10 ${full ? 'top-[max(0.75rem,env(safe-area-inset-top))]' : 'top-3'}`
    : 'self-end'
  return (
    <span className={`pointer-events-none inline-flex items-center gap-1 rounded-full bg-accent px-2.5 py-1 text-xs font-bold text-paper ${place}`}>
      <Icon aria-hidden className="size-3.5" strokeWidth={2.5} />
      {text}
    </span>
  )
}

type QuotaReachedProps = {
  quota: ReadQuota | null
  /** The limit the last request ran into (402) and when, before the quota is read again. */
  reached: { scope: AiQuotaScope; at: Date } | null
  kind: AiKind
}

/**
 * Under the camera, at a limit only: when more come, and a link to support Scale (once the
 * Tipeee page is set up). Supporters only meet the daily fair-use cap, said as such.
 */
export function QuotaReached({ kind, quota, reached }: QuotaReachedProps) {
  const { t, i18n } = useTranslation()
  const own = quota?.[kind] ?? null
  const blocked = reached ?? (own?.blockedBy && quota ? { scope: own.blockedBy, at: quota.readAt } : null)
  if (!blocked) return null

  const blockedBy = blocked.scope
  const at = formatReset(aiQuotaResetsAt(blockedBy, blocked.at), i18n.language, blockedBy === 'day')
  const supporter = quota?.supporter ?? false
  const supportUrl = quota && !supporter ? quota.supportUrl : null
  const text =
    supporter && blockedBy === 'day'
      ? t('support.capReached', { cap: AI_SUPPORTER_DAILY_CAP })
      : t(`search.quota.reached.${blockedBy}`, { at })
  return (
    <div role="status" className="flex w-full flex-col items-center gap-2 rounded-2xl bg-field px-3 py-3 text-center text-sm">
      <p className="text-ink">{text}</p>
      {supportUrl && (
        <a
          href={supportUrl}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1.5 font-semibold text-accent outline-none focus-visible:outline-2 focus-visible:outline-accent"
        >
          <Heart aria-hidden className="size-4 fill-accent" />
          {t('support.cta')}
        </a>
      )}
    </div>
  )
}
