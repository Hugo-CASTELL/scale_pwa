import { db } from '../prisma/db.js'
import { randomToken, sha256Hex } from './crypto.js'
import { SESSION_RENEW_BELOW_MS, SESSION_TOUCH_EVERY_MS, SESSION_TTL_MS } from './config.js'

export type SessionUser = { id: number; email: string; consentVersion: number }
export type SessionInfo = { id: string; userId: number; expiresAt: Date }

export async function createSession(userId: number, userAgent: string | undefined) {
  const token = randomToken()
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS)
  await db.orm.public.Session.create({
    id: sha256Hex(token),
    userId,
    expiresAt,
    userAgent: userAgent?.slice(0, 512) ?? null,
  })
  return { token, expiresAt }
}

/**
 * Look up the session behind a cookie token. Returns null if unknown or expired.
 * `renewed` is true when the expiry was pushed forward, so the cookie must be re-set.
 */
export async function validateSession(token: string): Promise<
  { user: SessionUser; session: SessionInfo; renewed: boolean } | null
> {
  const id = sha256Hex(token)
  const row = await db.orm.public.Session.where({ id }).include('user').first()
  if (!row) return null

  const now = Date.now()
  if (row.expiresAt.getTime() <= now) {
    await db.orm.public.Session.where({ id }).delete()
    return null
  }

  const renewed = row.expiresAt.getTime() - now < SESSION_RENEW_BELOW_MS
  const stale = now - row.lastSeenAt.getTime() > SESSION_TOUCH_EVERY_MS
  let expiresAt = row.expiresAt
  if (renewed || stale) {
    if (renewed) expiresAt = new Date(now + SESSION_TTL_MS)
    await db.orm.public.Session.where({ id }).update({ expiresAt, lastSeenAt: new Date(now) })
  }

  return {
    user: { id: row.user.id, email: row.user.email, consentVersion: row.user.consentVersion },
    session: { id, userId: row.userId, expiresAt },
    renewed,
  }
}

export async function invalidateSession(id: string): Promise<void> {
  await db.orm.public.Session.where({ id }).delete()
}

export async function invalidateAllSessions(userId: number): Promise<void> {
  await db.orm.public.Session.where({ userId }).deleteAll()
}
