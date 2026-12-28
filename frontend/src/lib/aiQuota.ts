import { useCallback, useEffect, useState } from 'react'
import { aiQuota, type AiQuota } from '@scale/shared'
import { api } from './api'
import { useOnline } from './useOnline'

/** The user's AI allowance as the server counts it, or null (offline, or it failed). */
export async function fetchQuota(): Promise<AiQuota | null> {
  try {
    const res = await api.ai.quota.$get()
    if (!res.ok) return null
    const quota = aiQuota.safeParse(await res.json())
    return quota.success ? quota.data : null
  } catch {
    return null
  }
}

/** The allowance, and when it was read: a reached limit's reset is counted from then. */
export type ReadQuota = AiQuota & { readAt: Date }

/**
 * The AI allowance, read when the component shows and back online. Call `refresh` after each AI
 * request: the server counted it. Null until read, and while offline.
 */
export function useAiQuota(): { quota: ReadQuota | null; refresh: () => void } {
  const online = useOnline()
  const [quota, setQuota] = useState<ReadQuota | null>(null)

  const refresh = useCallback(() => {
    void fetchQuota().then((fresh) => {
      if (fresh) setQuota({ ...fresh, readAt: new Date() })
    })
  }, [])

  useEffect(() => {
    if (online) refresh()
  }, [online, refresh])

  return { quota: online ? quota : null, refresh }
}

/** When a reached limit lifts, in the user's words: the time for a day, the date otherwise. */
export function formatReset(at: Date, language: string, withTime: boolean): string {
  return at.toLocaleString(language, withTime ? { weekday: 'long', hour: 'numeric', minute: '2-digit' } : { day: 'numeric', month: 'long' })
}
