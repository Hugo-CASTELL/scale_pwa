import { AI_TIMEOUT_MS, type AiConfig } from './config.js'
import { AiError, ensureOk } from './error.js'
import type { JsonRequest } from './request.js'

type GeminiResponse = {
  candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] }; finishReason?: string }[]
  promptFeedback?: { blockReason?: string }
}

/**
 * One generateContent call to the Gemini API, answered in JSON that follows `schema`
 * (structured output, `generationConfig.responseFormat`). The photos come first, then the text.
 */
export async function askGemini(config: AiConfig, { system, text, images, schema }: JsonRequest): Promise<string> {
  const model = encodeURIComponent(config.model)
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: 'POST',
    headers: {
      'x-goog-api-key': config.apiKey,
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: system }] },
      contents: [
        {
          role: 'user',
          parts: [...images.map(({ mediaType, data }) => ({ inlineData: { mimeType: mediaType, data } })), { text }],
        },
      ],
      generationConfig: {
        maxOutputTokens: config.maxOutputTokens,
        responseFormat: { text: { mimeType: 'APPLICATION_JSON', schema } },
      },
    }),
    signal: AbortSignal.timeout(AI_TIMEOUT_MS),
  })
  await ensureOk('Gemini', res)

  const body = (await res.json()) as GeminiResponse
  const [candidate] = body.candidates ?? []
  // Blocked prompt (no candidate), or stopped by a filter or the token limit: the JSON may be cut.
  if (!candidate || candidate.finishReason !== 'STOP') {
    const reason = body.promptFeedback?.blockReason ?? candidate?.finishReason
    throw new AiError(`Gemini stopped early (reason: ${reason})`)
  }
  const json = (candidate.content?.parts ?? [])
    .flatMap((part) => (part.text && !part.thought ? [part.text] : []))
    .join('')
  if (!json) throw new AiError('Gemini gave no text')
  return json
}
