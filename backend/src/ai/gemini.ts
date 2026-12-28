import type { AiAskInput } from '@scale/shared'
import { AI_TIMEOUT_MS, type AiConfig } from './config.js'
import { AiError, ensureOk } from './error.js'

type GeminiResponse = {
  candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] }; finishReason?: string }[]
  promptFeedback?: { blockReason?: string }
}

/** One generateContent call to the Gemini API: the photos first, then the prompt. */
export async function askGemini(config: AiConfig, { prompt, images }: AiAskInput): Promise<string> {
  const model = encodeURIComponent(config.model)
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: 'POST',
    headers: {
      'x-goog-api-key': config.apiKey,
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      contents: [
        {
          role: 'user',
          parts: [
            ...images.map(({ mediaType, data }) => ({ inline_data: { mime_type: mediaType, data } })),
            { text: prompt },
          ],
        },
      ],
      generationConfig: { maxOutputTokens: config.maxOutputTokens },
    }),
    signal: AbortSignal.timeout(AI_TIMEOUT_MS),
  })
  await ensureOk('Gemini', res)

  const body = (await res.json()) as GeminiResponse
  const [candidate] = body.candidates ?? []
  const text = (candidate?.content?.parts ?? [])
    .flatMap((part) => (part.text && !part.thought ? [part.text] : []))
    .join('')
  if (!text) {
    const reason = body.promptFeedback?.blockReason ?? candidate?.finishReason
    throw new AiError(`Gemini gave no text (reason: ${reason})`)
  }
  return text
}
