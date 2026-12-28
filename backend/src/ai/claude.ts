import type { AiAskInput } from '@scale/shared'
import { AI_TIMEOUT_MS, type AiConfig } from './config.js'
import { AiError, ensureOk } from './error.js'

type ClaudeResponse = {
  content?: { type: string; text?: string }[]
  stop_reason?: string
}

/** One message to the Anthropic Messages API: the photos first, then the prompt. */
export async function askClaude(config: AiConfig, { prompt, images }: AiAskInput): Promise<string> {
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
      messages: [
        {
          role: 'user',
          content: [
            ...images.map(({ mediaType, data }) => ({
              type: 'image',
              source: { type: 'base64', media_type: mediaType, data },
            })),
            { type: 'text', text: prompt },
          ],
        },
      ],
    }),
    signal: AbortSignal.timeout(AI_TIMEOUT_MS),
  })
  await ensureOk('Claude', res)

  const body = (await res.json()) as ClaudeResponse
  const text = (body.content ?? [])
    .flatMap((block) => (block.type === 'text' && block.text ? [block.text] : []))
    .join('')
  if (!text) throw new AiError(`Claude gave no text (stop_reason: ${body.stop_reason})`)
  return text
}
