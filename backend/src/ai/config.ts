export type AiProvider = 'claude' | 'gemini'

export type AiConfig = {
  provider: AiProvider
  model: string
  apiKey: string
  maxOutputTokens: number
}

/** How long to wait for the provider's answer. */
export const AI_TIMEOUT_MS = 60_000

function readConfig(): AiConfig | null {
  const provider = process.env['AI_PROVIDER']?.trim()
  if (!provider) return null
  if (provider !== 'claude' && provider !== 'gemini') {
    console.warn(`[ai] AI_PROVIDER must be "claude" or "gemini", not "${provider}": AI requests are off`)
    return null
  }
  const model = process.env['AI_MODEL']?.trim()
  const apiKey = process.env[provider === 'claude' ? 'ANTHROPIC_API_KEY' : 'GEMINI_API_KEY']?.trim()
  if (!model || !apiKey) {
    const key = provider === 'claude' ? 'ANTHROPIC_API_KEY' : 'GEMINI_API_KEY'
    console.warn(`[ai] AI_PROVIDER is ${provider} but AI_MODEL or ${key} is not set: AI requests are off`)
    return null
  }
  const maxOutputTokens = Number(process.env['AI_MAX_OUTPUT_TOKENS'] || 2048)
  if (!Number.isInteger(maxOutputTokens) || maxOutputTokens <= 0) {
    console.warn('[ai] AI_MAX_OUTPUT_TOKENS must be a positive integer: AI requests are off')
    return null
  }
  return { provider, model, apiKey, maxOutputTokens }
}

/** Read once at startup. Null: AI requests are off (no provider, or it is set up wrong). */
export const aiConfig: AiConfig | null = readConfig()

/** Free users' AI requests, all of them together, in one UTC month. Supporters aren't counted. */
function readFreeMonthlyCap(): number {
  const cap = Number(process.env['AI_FREE_MONTHLY_CAP'] || 1000)
  if (Number.isInteger(cap) && cap >= 0) return cap
  console.warn('[ai] AI_FREE_MONTHLY_CAP must be a whole number: using 1000')
  return 1000
}

export const aiFreeMonthlyCap: number = readFreeMonthlyCap()

/** A stand-in Tipeee page, so the support link shows in dev while SUPPORT_URL is empty. Never in production. */
const FAKE_SUPPORT_URL = 'https://en.tipeee.com/scale-fake'

/** The Tipeee page where people support Scale. Null: the app shows no support link (production only). */
export const supportUrl: string | null =
  process.env['SUPPORT_URL']?.trim() || (process.env['NODE_ENV'] === 'production' ? null : FAKE_SUPPORT_URL)
