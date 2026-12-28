import { useSyncExternalStore } from 'react'
import { AI_CONSENT_VERSION, CONSENT_VERSION, FOOD_CONSENT_VERSION, PLAN_CONSENT_VERSION, type Me } from '@scale/shared'
import { api, onUnauthorized } from './api'
import { kv } from './kv'
import { clearUserData } from './localData'

/**
 * Auth state for an offline-capable PWA.
 *
 * The real credential is an HttpOnly session cookie (90-day sliding expiry) that JS
 * never sees. To open the app offline we cache the last known `me` in IndexedDB and
 * trust it until the server says otherwise (a 401 when back online).
 */
export type AuthState =
  | { status: 'loading' }
  | { status: 'signed-out' }
  | { status: 'signed-in'; me: Me }

const ME_KEY = 'auth.me'
// Set when the user signs out while offline: the HttpOnly cookie can't be cleared
// from JS, so the server-side logout is sent as soon as we're back online.
const PENDING_LOGOUT_KEY = 'auth.pendingLogout'

let state: AuthState = { status: 'loading' }
const subscribers = new Set<() => void>()

function setState(next: AuthState) {
  state = next
  subscribers.forEach((fn) => fn())
}

async function signedOut() {
  setState({ status: 'signed-out' })
  await kv.del(ME_KEY).catch(() => {})
}

async function signedIn(me: Me) {
  setState({ status: 'signed-in', me })
  await kv.set(ME_KEY, me).catch(() => {})
}

onUnauthorized(() => {
  if (state.status === 'signed-in') void signedOut()
})

/** Ask the server who we are. Network failures (offline) leave the cached state alone. */
async function revalidate() {
  if (!navigator.onLine) return
  try {
    if (await kv.get<boolean>(PENDING_LOGOUT_KEY)) {
      const res = await api.auth.logout.$post()
      if (res.ok) await kv.del(PENDING_LOGOUT_KEY)
      return
    }
    const res = await api.auth.me.$get()
    if (res.ok) await signedIn(await res.json())
    // requireAuth's 401 isn't part of the route's inferred types, hence the widening.
    else if ((res.status as number) === 401) await signedOut()
  } catch {
    // Offline or server unreachable: keep whatever we had.
  }
}

async function init() {
  try {
    const [cached, pendingLogout] = await Promise.all([
      kv.get<Me>(ME_KEY),
      kv.get<boolean>(PENDING_LOGOUT_KEY),
    ])
    setState(cached && !pendingLogout ? { status: 'signed-in', me: cached } : { status: 'signed-out' })
  } catch (e) {
    // IndexedDB unavailable (private mode, blocked, corrupt): no offline cache,
    // but the cookie session still works online.
    console.warn('[auth] local cache unavailable', e)
    setState({ status: 'signed-out' })
  }
  await revalidate()
}

void init()
window.addEventListener('online', () => void revalidate())
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') void revalidate()
})

/** Calls `fn` on every change of the auth state. Returns the unsubscribe function. */
export function onAuthChange(fn: () => void): () => void {
  subscribers.add(fn)
  return () => subscribers.delete(fn)
}

export function useAuth(): AuthState {
  return useSyncExternalStore(onAuthChange, () => state)
}

/** The signed-in user, or null. For code outside React (useMe is the hook). */
export function signedInUser(): Me | null {
  return state.status === 'signed-in' ? state.me : null
}

/** The signed-in user. Only call it below App's signed-in branch, which guarantees it. */
export function useMe(): Me {
  const auth = useAuth()
  if (auth.status !== 'signed-in') throw new Error('useMe() called while not signed in')
  return auth.me
}

export type AuthError ='invalid_code' | 'rate_limited' | 'offline' | 'unknown'

function failure(e: unknown): AuthError {
  return e instanceof TypeError || !navigator.onLine ? 'offline' : 'unknown'
}

export async function requestCode(email: string): Promise<AuthError | null> {
  try {
    const res = await api.auth['request-code'].$post({ json: { email } })
    if (res.ok) return null
    return res.status === 429 ? 'rate_limited' : 'unknown'
  } catch (e) {
    return failure(e)
  }
}

/** Only called once the consent box is ticked: the server refuses a sign-in without it. */
export async function verifyCode(email: string, code: string): Promise<AuthError | null> {
  try {
    const res = await api.auth['verify-code'].$post({ json: { email, code, consent: true, consentVersion: CONSENT_VERSION } })
    if (res.ok) {
      await kv.del(PENDING_LOGOUT_KEY).catch(() => {})
      await signedIn(await res.json())
      return null
    }
    if (res.status === 429) return 'rate_limited'
    return res.status === 400 ? 'invalid_code' : 'unknown'
  } catch (e) {
    return failure(e)
  }
}

/**
 * Whether the user agreed to a consent text that names calorie plans (version 2 or later). A `me`
 * cached by an older version of the app has no version: it predates them.
 */
export function hasPlanConsent(me: Me): boolean {
  return (me.consentVersion ?? 1) >= PLAN_CONSENT_VERSION
}

/** Whether the user agreed to a consent text that names AI estimates (version 3 or later). */
export function hasAiConsent(me: Me): boolean {
  return (me.consentVersion ?? 1) >= AI_CONSENT_VERSION
}

/** Whether the user agreed to a consent text that names saved and public foods (version 4 or later). */
export function hasFoodConsent(me: Me): boolean {
  return (me.consentVersion ?? 1) >= FOOD_CONSENT_VERSION
}

/** Agrees to the current consent text, for the signed-in user. Needs the network. */
export async function giveConsent(): Promise<AuthError | null> {
  try {
    const res = await api.auth.consent.$post()
    if (!res.ok) return 'unknown'
    await signedIn(await res.json())
    return null
  } catch (e) {
    return failure(e)
  }
}

/**
 * Deletes the account on the server, with everything in it, then wipes it from this device
 * and signs out. Needs the network: offline, it fails and nothing is deleted.
 */
export async function deleteAccount(): Promise<void> {
  const me = signedInUser()
  if (!me) throw new Error('Not signed in')
  const res = await api.auth.account.$delete()
  if (!res.ok) throw new Error(`Account deletion failed: ${res.status}`)
  // Gone on the server: if the device can't be wiped now, at least nothing will sync back.
  await clearUserData(me.id).catch((error: unknown) => console.warn('[auth] could not wipe this device', error))
  await signedOut()
}

export async function logout(): Promise<void> {
  try {
    const res = await api.auth.logout.$post()
    if (!res.ok) throw new Error(String(res.status))
  } catch {
    await kv.set(PENDING_LOGOUT_KEY, true).catch(() => {})
  }
  await signedOut()
}
