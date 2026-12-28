import { toMealOutput, type AiMealInput, type AiMealOutput } from '@scale/shared'
import { askClaude } from './claude.js'
import type { AiConfig } from './config.js'
import { AiError } from './error.js'
import { askGemini } from './gemini.js'
import { MEAL_JSON_SCHEMA, MEAL_SYSTEM_PROMPT, mealUserText } from './meal.js'
import type { JsonRequest } from './request.js'

export { aiConfig } from './config.js'
export { AiError } from './error.js'

function askJson(config: AiConfig, request: JsonRequest): Promise<string> {
  return config.provider === 'claude' ? askClaude(config, request) : askGemini(config, request)
}

/**
 * The provider's estimate of the meal in the photos. Throws an AiError if it fails, or if its
 * answer is malformed or impossible (zero grams, macros heavier than the portion…).
 */
export async function askMeal(config: AiConfig, input: AiMealInput): Promise<AiMealOutput> {
  const json = await askJson(config, {
    system: MEAL_SYSTEM_PROMPT,
    text: mealUserText(input),
    images: input.images,
    schema: MEAL_JSON_SCHEMA,
  })
  let raw: unknown
  try {
    raw = JSON.parse(json)
  } catch {
    throw new AiError(`Answer is not JSON: ${json.slice(0, 500)}`)
  }
  const output = toMealOutput(raw)
  if (!output) throw new AiError(`Answer is impossible or malformed: ${json.slice(0, 500)}`)
  return output
}
