import {
  toLabelOutput,
  toMealOutput,
  type AiLabelInput,
  type AiLabelOutput,
  type AiMealInput,
  type AiMealOutput,
} from '@scale/shared'
import { askClaude } from './claude.js'
import type { AiConfig } from './config.js'
import { AiError } from './error.js'
import { askGemini } from './gemini.js'
import { LABEL_JSON_SCHEMA, LABEL_SYSTEM_PROMPT, LABEL_USER_TEXT } from './label.js'
import { MEAL_JSON_SCHEMA, MEAL_SYSTEM_PROMPT, mealUserText } from './meal.js'
import type { JsonRequest } from './request.js'

export { aiConfig } from './config.js'
export { AiError } from './error.js'

/**
 * Asks the configured provider for JSON that follows `request.schema`, and turns it into the
 * API's answer with `convert`. Throws an AiError if the provider fails, or if `convert` refuses
 * the answer (malformed or impossible: it returns null).
 */
async function askJson<T>(config: AiConfig, request: JsonRequest, convert: (raw: unknown) => T | null): Promise<T> {
  const json = await (config.provider === 'claude' ? askClaude(config, request) : askGemini(config, request))
  let raw: unknown
  try {
    raw = JSON.parse(json)
  } catch {
    throw new AiError(`Answer is not JSON: ${json.slice(0, 500)}`)
  }
  const output = convert(raw)
  if (output === null) throw new AiError(`Answer is impossible or malformed: ${json.slice(0, 500)}`)
  return output
}

/** The provider's estimate of the meal in the photos (zero grams, macros heavier than the portion… throw). */
export function askMeal(config: AiConfig, input: AiMealInput): Promise<AiMealOutput> {
  const request = { system: MEAL_SYSTEM_PROMPT, text: mealUserText(input), images: input.images, schema: MEAL_JSON_SCHEMA }
  return askJson(config, request, toMealOutput)
}

/** The nutrition label in the photos, as printed, converted to per 100 by our code (toLabelOutput). */
export function askLabel(config: AiConfig, input: AiLabelInput): Promise<AiLabelOutput> {
  const request = { system: LABEL_SYSTEM_PROMPT, text: LABEL_USER_TEXT, images: input.images, schema: LABEL_JSON_SCHEMA }
  return askJson(config, request, toLabelOutput)
}
