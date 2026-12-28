import { Hono } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import { zValidator } from '@hono/zod-validator'
import { AI_CONSENT_VERSION, AI_MAX_IMAGE_BYTES, AI_MAX_IMAGES, aiMealInput, aiMealOutput, type AiMealOutput } from '@scale/shared'
import { aiConfig, askMeal } from '../ai/index.js'
import { requireAuth, type AuthEnv } from '../auth/middleware.js'
import { RateLimiter } from '../auth/rate-limit.js'

const MINUTE = 60_000
const DAY = 24 * 60 * MINUTE

/** Each request costs money: a cap per user, well above any real use. */
const perUser = new RateLimiter([
  { max: 10, windowMs: MINUTE },
  { max: 100, windowMs: DAY },
])

/** Every photo at its largest, as base64 (4/3 bigger), plus room for the description and JSON. */
const MAX_BODY_BYTES = Math.ceil((AI_MAX_IMAGES * AI_MAX_IMAGE_BYTES * 4) / 3) + 64 * 1024

/**
 * Photos of a meal (and what the user says about it), estimated by the AI provider set in the
 * server's env (AI_PROVIDER), whose key never leaves the server. The prompt lives in ai/meal.ts:
 * the client can't send its own. Nothing is stored.
 */
export const aiRoutes = new Hono<AuthEnv>().post(
  '/meal',
  bodyLimit({
    maxSize: MAX_BODY_BYTES,
    onError: (c) => c.json({ error: 'too_large' } as const, 413),
  }),
  requireAuth,
  zValidator('json', aiMealInput),
  async (c) => {
    const user = c.var.user!
    // The photos go to Anthropic or Google: only with the consent text that names them.
    if (user.consentVersion < AI_CONSENT_VERSION) return c.json({ error: 'consent_required' } as const, 403)
    if (!aiConfig) return c.json({ error: 'ai_unavailable' } as const, 503)
    if (!perUser.take(String(user.id))) return c.json({ error: 'rate_limited' } as const, 429)

    let output: AiMealOutput
    try {
      output = await askMeal(aiConfig, c.req.valid('json'))
    } catch (e) {
      console.error(`[ai] meal estimate for user ${user.id} failed:`, e)
      return c.json({ error: 'ai_failed' } as const, 502)
    }
    return c.json(aiMealOutput.parse(output), 200)
  },
)
