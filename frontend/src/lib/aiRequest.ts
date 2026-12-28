export type AiError = 'offline' | 'consent_required' | 'rate_limited' | 'unavailable' | 'failed'

export type AiResult<T> = { ok: true; output: T } | { ok: false; error: AiError }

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
    if (res.status === 503) return { ok: false, error: 'unavailable' }
    return { ok: false, error: 'failed' }
  } catch (error) {
    return { ok: false, error: networkError(error, signal) }
  }
}
