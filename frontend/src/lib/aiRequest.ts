import { aiQuotaReached, type AiQuotaScope } from '@scale/shared'

export type AiError = 'offline' | 'consent_required' | 'rate_limited' | 'quota_reached' | 'unavailable' | 'failed'

/** `scope`: with quota_reached, which limit was reached (the day's, the month's, or everyone's free requests). */
export type AiResult<T> = { ok: true; output: T } | { ok: false; error: AiError; scope?: AiQuotaScope }

/** A fetch that threw: offline, or failed. Rethrown when aborted, which is no failure. */
export function networkError(error: unknown, signal?: AbortSignal): 'offline' | 'failed' {
  if (signal?.aborted) throw error
  return error instanceof TypeError || !navigator.onLine ? 'offline' : 'failed'
}

/** The answer of one of our /api/ai endpoints, or why there is none. Needs the network. */
export async function aiRequest<T>(
  request: Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>,
  signal?: AbortSignal,
): Promise<AiResult<T>> {
  try {
    const res = await request
    if (res.ok) return { ok: true, output: (await res.json()) as T }
    if (res.status === 403) return { ok: false, error: 'consent_required' }
    if (res.status === 429) return { ok: false, error: 'rate_limited' }
    if (res.status === 402) {
      const body = aiQuotaReached.safeParse(await res.json().catch(() => null))
      return { ok: false, error: 'quota_reached', scope: body.success ? body.data.scope : 'day' }
    }
    if (res.status === 503) return { ok: false, error: 'unavailable' }
    return { ok: false, error: 'failed' }
  } catch (error) {
    return { ok: false, error: networkError(error, signal) }
  }
}
