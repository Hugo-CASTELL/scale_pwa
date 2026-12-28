import { z } from 'zod'

/**
 * The version of the consent text on the sign-in screen. Raise it when the text names new
 * data: a user who agreed to an older one is asked again before that data is stored.
 * 1: food and weights. 2: also sex, age, height, body fat, training and calorie targets.
 * 3: also the prompts and photos sent to an AI provider (Anthropic or Google).
 * 4: also foods saved from a label, and public foods: seen by every user, kept without
 * their author after the account is deleted.
 */
export const CONSENT_VERSION = 4

/** The consent version that first named calorie plans: needed to store one. */
export const PLAN_CONSENT_VERSION = 2
/** The consent version that first named AI requests: needed to send one. */
export const AI_CONSENT_VERSION = 3
/** The consent version that first named saved and public foods: needed to read a label and save it. */
export const FOOD_CONSENT_VERSION = 4

export const emailField = z.string().trim().toLowerCase().pipe(z.email().max(254))

export const requestCodeInput = z.object({
  email: emailField,
})
export type RequestCodeInput = z.infer<typeof requestCodeInput>

export const verifyCodeInput = z.object({
  email: emailField,
  code: z.string().regex(/^\d{6}$/),
  /** Ticked on the sign-in screen: the privacy policy, and storing the health data logged. */
  consent: z.literal(true),
  /**
   * The text the box was next to. 1 when missing: an old version of the app, still cached on
   * a phone, shows the old text, which doesn't count as agreeing to the new one.
   */
  consentVersion: z.number().int().min(1).max(CONSENT_VERSION).default(1),
})
export type VerifyCodeInput = z.infer<typeof verifyCodeInput>

export const me = z.object({
  id: z.number().int(),
  email: z.string(),
  /** The consent text last agreed to. Missing in a `me` cached by an older app: read it as 1. */
  consentVersion: z.number().int(),
})
export type Me = z.infer<typeof me>
