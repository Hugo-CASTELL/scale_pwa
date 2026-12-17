import { createMiddleware } from 'hono/factory'
import { clearSessionCookie, readSessionCookie, writeSessionCookie } from './cookie.js'
import { validateSession, type SessionInfo, type SessionUser } from './session.js'

export type AuthEnv = {
  Variables: {
    user: SessionUser | null
    session: SessionInfo | null
  }
}

export type AuthedEnv = {
  Variables: {
    user: SessionUser
    session: SessionInfo
  }
}

/** Resolves the session cookie into `c.var.user` / `c.var.session` (or null). */
export const sessionMiddleware = createMiddleware<AuthEnv>(async (c, next) => {
  const token = readSessionCookie(c)
  const result = token ? await validateSession(token) : null
  if (token && !result) clearSessionCookie(c)
  if (token && result?.renewed) writeSessionCookie(c, token, result.session.expiresAt)
  c.set('user', result?.user ?? null)
  c.set('session', result?.session ?? null)
  await next()
})

/** Rejects the request with 401 unless a valid session was resolved. */
export const requireAuth = createMiddleware<AuthedEnv>(async (c, next) => {
  if (!c.var.user || !c.var.session) {
    return c.json({ error: 'unauthenticated' } as const, 401)
  }
  await next()
})
