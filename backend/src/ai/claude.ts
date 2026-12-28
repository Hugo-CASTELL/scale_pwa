import { AI_TIMEOUT_MS, type AiConfig } from './config.js'
import { AiError, ensureOk } from './error.js'
import type { JsonRequest } from './request.js'

type ClaudeResponse = {
  content?: { type: string; text?: string }[]
  stop_reason?: string
}

/**
 * One message to the Anthropic Messages API, answered in JSON that follows `schema`
 * (structured outputs, `output_config.format`). The photos come first, then the text.
 */
export async function askClaude(config: AiConfig, { system, text, images, schema }: JsonRequest): Promise<string> {
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'x-api-key': config.apiKey,
      'anthropic-version': '2023-06-01',
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      model: config.model,
      max_tokens: config.maxOutputTokens,
      system,
      messages: [
        {
          role: 'user',
          content: [
            ...images.map(({ mediaType, data }) => ({
              type: 'image',
              source: { type: 'base64', media_type: mediaType, data },
            })),
            { type: 'text', text },
          ],
        },
      ],
      output_config: { format: { type: 'json_schema', schema } },
    }),
    signal: AbortSignal.timeout(AI_TIMEOUT_MS),
  })
  await ensureOk('Claude', res)

  const body = (await res.json()) as ClaudeResponse
  // A refusal or the token limit ends the answer early: its JSON may be cut or missing.
  if (body.stop_reason !== 'end_turn') throw new AiError(`Claude stopped early (stop_reason: ${body.stop_reason})`)
  const json = (body.content ?? []).findLast((block) => block.type === 'text')?.text
  if (!json) throw new AiError('Claude gave no text')
  return json
}
