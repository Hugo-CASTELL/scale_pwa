import { Hono } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import { zValidator } from '@hono/zod-validator'
import {
  AI_CONSENT_VERSION,
  AI_MAX_IMAGE_BYTES,
  FOOD_CONSENT_VERSION,
  AI_MAX_IMAGES,
  aiLabelInput,
  aiLabelOutput,
  aiMealInput,
  aiMealOutput,
  aiQuota,
  isAiResult,
  utcDay,
  type AiKind,
  type AiQuotaReached,
} from '@scale/shared'
import { aiConfig, askLabel, askMeal } from '../ai/index.js'
import { aiFreeMonthlyCap, supportUrl, type AiConfig } from '../ai/config.js'
import { readQuota, releaseUse, reserveAi } from '../ai/quota.js'
import { requireAuth, type AuthEnv } from '../auth/middleware.js'
import { RateLimiter } from '../auth/rate-limit.js'
import type { SessionUser } from '../auth/session.js'

const MINUTE = 60_000
const DAY = 24 * 60 * MINUTE

/** Each request costs money: a cap per user, well above any real use. Meals and labels together. */
const perUser = new RateLimiter([
  { max: 10, windowMs: MINUTE },
  { max: 100, windowMs: DAY },
])

/** Every photo at its largest, as base64 (4/3 bigger), plus room for the description and JSON. */
const MAX_BODY_BYTES = Math.ceil((AI_MAX_IMAGES * AI_MAX_IMAGE_BYTES * 4) / 3) + 64 * 1024

const limitBody = bodyLimit({
  maxSize: MAX_BODY_BYTES,
  onError: (c) => c.json({ error: 'too_large' } as const, 413),
})

/**
 * Runs an AI request for the signed-in user, once allowed: the photos go to Anthropic or Google,
 * so only with a consent text that names them (and, for labels, the Scale database); only if a
 * provider is set up; within the rate limit and the user's allowance (shared's AI_ALLOWANCES).
 * The attempt and the use are taken before the provider is asked; the use is given back when
 * the answer has no result. The photos are not stored, only the counts.
 */
async function runAi<T extends { ok: boolean }>(
  user: SessionUser,
  minConsent: number,
  kind: AiKind,
  what: string,
  ask: (config: AiConfig) => Promise<T>,
) {
  if (user.consentVersion < minConsent) return { error: 'consent_required', status: 403 } as const
  if (!aiConfig) return { error: 'ai_unavailable', status: 503 } as const
  if (!perUser.take(String(user.id))) return { error: 'rate_limited', status: 429 } as const

  const now = new Date()
  const reserved = await reserveAi(user.id, kind, now, aiFreeMonthlyCap)
  if (!reserved.ok) return { error: 'quota_reached', scope: reserved.scope, status: 402 } as const

  let output: T | null = null
  try {
    output = await ask(aiConfig)
    return { output }
  } catch (e) {
    console.error(`[ai] ${what} for user ${user.id} failed:`, e)
    return { error: 'ai_failed', status: 502 } as const
  } finally {
    if (output === null || !isAiResult(output)) {
      await releaseUse(user.id, kind, utcDay(now)).catch((e: unknown) => {
        console.error(`[ai] giving back the ${kind} use of user ${user.id} failed:`, e)
      })
    }
  }
}

/**
 * Photos sent to the AI provider set in the server's env (AI_PROVIDER), whose key never leaves
 * the server. The prompts live in ai/: the client can't send its own.
 */
export const aiRoutes = new Hono<AuthEnv>()
  // Whether the user is a supporter, until when, and the results left today for each kind.
  .get('/quota', requireAuth, async (c) => {
    const quota = await readQuota(c.var.user!.id, new Date(), aiFreeMonthlyCap)
    return c.json(aiQuota.parse({ ...quota, supportUrl }), 200)
  })
  // A meal's name, weight, calories and macros, estimated from photos and a description.
  .post('/meal', limitBody, requireAuth, zValidator('json', aiMealInput), async (c) => {
    const result = await runAi(c.var.user!, AI_CONSENT_VERSION, 'meal', 'meal estimate', (config) => askMeal(config, c.req.valid('json')))
    if ('scope' in result && result.scope) return c.json({ error: 'quota_reached', scope: result.scope } satisfies AiQuotaReached, 402)
    if ('error' in result) return c.json({ error: result.error }, result.status)
    return c.json(aiMealOutput.parse(result.output), 200)
  })
  // A nutrition label, read as printed, per 100 g or ml.
  .post('/label', limitBody, requireAuth, zValidator('json', aiLabelInput), async (c) => {
    const result = await runAi(c.var.user!, FOOD_CONSENT_VERSION, 'label', 'label reading', (config) => askLabel(config, c.req.valid('json')))
    if ('scope' in result && result.scope) return c.json({ error: 'quota_reached', scope: result.scope } satisfies AiQuotaReached, 402)
    if ('error' in result) return c.json({ error: result.error }, result.status)
    return c.json(aiLabelOutput.parse(result.output), 200)
  })
