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
} from '@scale/shared'
import { aiConfig, askLabel, askMeal } from '../ai/index.js'
import type { AiConfig } from '../ai/config.js'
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
 * provider is set up; within the rate limit. Nothing is stored.
 */
async function runAi<T>(
  user: SessionUser,
  minConsent: number,
  what: string,
  ask: (config: AiConfig) => Promise<T>,
) {
  if (user.consentVersion < minConsent) return { error: 'consent_required', status: 403 } as const
  if (!aiConfig) return { error: 'ai_unavailable', status: 503 } as const
  if (!perUser.take(String(user.id))) return { error: 'rate_limited', status: 429 } as const
  try {
    return { output: await ask(aiConfig) }
  } catch (e) {
    console.error(`[ai] ${what} for user ${user.id} failed:`, e)
    return { error: 'ai_failed', status: 502 } as const
  }
}

/**
 * Photos sent to the AI provider set in the server's env (AI_PROVIDER), whose key never leaves
 * the server. The prompts live in ai/: the client can't send its own.
 */
export const aiRoutes = new Hono<AuthEnv>()
  // A meal's name, weight, calories and macros, estimated from photos and a description.
  .post('/meal', limitBody, requireAuth, zValidator('json', aiMealInput), async (c) => {
    const result = await runAi(c.var.user!, AI_CONSENT_VERSION, 'meal estimate', (config) => askMeal(config, c.req.valid('json')))
    if ('error' in result) return c.json({ error: result.error }, result.status)
    return c.json(aiMealOutput.parse(result.output), 200)
  })
  // A nutrition label, read as printed, per 100 g or ml.
  .post('/label', limitBody, requireAuth, zValidator('json', aiLabelInput), async (c) => {
    const result = await runAi(c.var.user!, FOOD_CONSENT_VERSION, 'label reading', (config) => askLabel(config, c.req.valid('json')))
    if ('error' in result) return c.json({ error: result.error }, result.status)
    return c.json(aiLabelOutput.parse(result.output), 200)
  })
