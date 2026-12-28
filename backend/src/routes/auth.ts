import { Hono, type Context } from 'hono'
import { zValidator } from '@hono/zod-validator'
import { getConnInfo } from '@hono/node-server/conninfo'
import { and } from '@prisma/orm-postgres/orm-client'
import { CONSENT_VERSION, requestCodeInput, verifyCodeInput, type Me } from '@scale/shared'
import { db } from '../prisma/db.js'
import { CODE_MAX_ATTEMPTS, CODE_TTL_MS } from '../auth/config.js'
import { clearSessionCookie, writeSessionCookie } from '../auth/cookie.js'
import { hashesEqual, randomCode, sha256Hex } from '../auth/crypto.js'
import { sendLoginCode } from '../auth/mailer.js'
import { requireAuth, type AuthEnv } from '../auth/middleware.js'
import { RateLimiter } from '../auth/rate-limit.js'
import { createSession, invalidateSession } from '../auth/session.js'

const MINUTE = 60_000
const HOUR = 60 * MINUTE

const perEmail = new RateLimiter([
  { max: 1, windowMs: MINUTE },
  { max: 6, windowMs: HOUR },
])
const perIp = new RateLimiter([{ max: 20, windowMs: HOUR }])
const verifyPerIp = new RateLimiter([{ max: 30, windowMs: 15 * MINUTE }])

/** nginx sets X-Real-IP in prod; in dev, fall back to the socket address. */
function clientIp(c: Context): string {
  const forwarded = c.req.header('x-real-ip')
  if (forwarded) return forwarded
  try {
    return getConnInfo(c).remote.address ?? 'unknown'
  } catch {
    return 'unknown' // e.g. app.request() in tests: no socket
  }
}

export const authRoutes = new Hono<AuthEnv>()
  .post('/request-code', zValidator('json', requestCodeInput), async (c) => {
    const { email } = c.req.valid('json')
    if (!perIp.take(clientIp(c)) || !perEmail.take(email)) {
      return c.json({ error: 'rate_limited' } as const, 429)
    }

    const now = new Date()
    // A new code replaces any earlier one still pending for this address.
    await db.orm.public.LoginCode
      .where((l) => and(l.email.eq(email), l.consumedAt.isNull()))
      .updateAll({ consumedAt: now })

    const code = randomCode()
    await db.orm.public.LoginCode.create({
      email,
      codeHash: sha256Hex(code),
      expiresAt: new Date(now.getTime() + CODE_TTL_MS),
    })
    await sendLoginCode(email, code)

    // Same answer whether or not an account exists: signup and login are one flow.
    return c.body(null, 204)
  })

  .post('/verify-code', zValidator('json', verifyCodeInput), async (c) => {
    const { email, code, consentVersion } = c.req.valid('json')
    if (!verifyPerIp.take(clientIp(c))) {
      return c.json({ error: 'rate_limited' } as const, 429)
    }

    const now = new Date()
    const pending = await db.orm.public.LoginCode
      .where((l) => and(l.email.eq(email), l.consumedAt.isNull(), l.expiresAt.gt(now)))
      .orderBy((l) => l.createdAt.desc())
      .first()

    if (!pending || pending.attempts >= CODE_MAX_ATTEMPTS) {
      return c.json({ error: 'max_attempts' } as const, 400)
    }

    if (!hashesEqual(pending.codeHash, sha256Hex(code))) {
      const attempts = pending.attempts + 1
      await db.orm.public.LoginCode.where({ id: pending.id }).update({
        attempts,
        // Burn the code after too many wrong guesses.
        ...(attempts >= CODE_MAX_ATTEMPTS ? { consumedAt: now } : {}),
      })
      return c.json({ error: 'invalid_code' } as const, 400)
    }

    // Consume the code only if nobody else consumed it first (single use).
    const consumed = await db.orm.public.LoginCode
      .where((l) => and(l.id.eq(pending.id), l.consumedAt.isNull()))
      .updateAndCount({ consumedAt: now })
    if (consumed !== 1) {
      return c.json({ error: 'invalid_code' } as const, 400)
    }

    // The consent box was ticked (verifyCodeInput requires it): keep when and which text, as proof.
    let user = await db.orm.public.User.upsert({
      create: { email, consentedAt: now, consentVersion },
      update: { consentedAt: now },
      conflictOn: { email },
    })
    // Never lowered: agreeing to an old text again, from an old cached app, doesn't take back a newer one.
    if (user.consentVersion < consentVersion) {
      user = { ...user, consentVersion }
      await db.orm.public.User.where({ id: user.id }).update({ consentVersion })
    }
    const { token, expiresAt } = await createSession(user.id, c.req.header('user-agent'))
    writeSessionCookie(c, token, expiresAt)

    const me: Me = { id: user.id, email: user.email, consentVersion: user.consentVersion }
    return c.json(me, 200)
  })

  .get('/me', requireAuth, (c) => {
    const { id, email, consentVersion } = c.var.user
    const me: Me = { id, email, consentVersion }
    return c.json(me, 200)
  })

  // Agreeing to the current consent text, signed in: asked before storing data the text the
  // user agreed to at sign-in didn't name (calorie plans from version 2, AI requests from 3).
  .post('/consent', requireAuth, async (c) => {
    const { id, email } = c.var.user
    await db.orm.public.User.where({ id }).update({ consentVersion: CONSENT_VERSION, consentedAt: new Date() })
    const me: Me = { id, email, consentVersion: CONSENT_VERSION }
    return c.json(me, 200)
  })

  // GDPR right to erasure. The cascade removes the sessions, food log, weights and plans with
  // the user; the sign-in codes are only linked by email, so they go separately. Private foods
  // go too; public ones stay in the Scale database, without their author (userId set to null by
  // the foreign key).
  .delete('/account', requireAuth, async (c) => {
    const { id, email } = c.var.user
    await db.transaction(async (tx) => {
      await tx.orm.public.LoginCode.where({ email }).deleteAll()
      await tx.orm.public.Food.where({ userId: id, isPublic: false }).deleteAll()
      await tx.orm.public.User.where({ id }).delete()
    })
    clearSessionCookie(c)
    return c.body(null, 204)
  })

  .post('/logout', async (c) => {
    if (c.var.session) await invalidateSession(c.var.session.id)
    clearSessionCookie(c)
    return c.body(null, 204)
  })
