import type { AiAskInput } from '@scale/shared'
import { askClaude } from './claude.js'
import type { AiConfig } from './config.js'
import { askGemini } from './gemini.js'

export { aiConfig } from './config.js'
export { AiError } from './error.js'

/** Sends the prompt and photos to the configured provider and returns its text answer. */
export function askAi(config: AiConfig, input: AiAskInput): Promise<string> {
  return config.provider === 'claude' ? askClaude(config, input) : askGemini(config, input)
}
