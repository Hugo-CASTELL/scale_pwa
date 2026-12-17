import { hc } from 'hono/client'
import type { AppType } from '@scale/backend'

type UnauthorizedListener = () => void
const listeners = new Set<UnauthorizedListener>()

/** Called whenever any API call answers 401 (session expired or revoked). */
export function onUnauthorized(fn: UnauthorizedListener): () => void {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

const fetchWithAuth: typeof fetch = async (input, init) => {
  // Same-origin: the HttpOnly session cookie is sent automatically.
  const res = await fetch(input, { ...init, credentials: 'same-origin' })
  if (res.status === 401) listeners.forEach((fn) => fn())
  return res
}

export const api = hc<AppType>('/api', { fetch: fetchWithAuth })
