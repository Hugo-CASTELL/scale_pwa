import { z } from 'zod'

/** At most this many photos in one AI request. */
export const AI_MAX_IMAGES = 4
/** Per photo, decoded. Claude's own limit; four of them stay under Gemini's 20 MB per request. */
export const AI_MAX_IMAGE_BYTES = 5 * 1024 * 1024

/** A photo as base64 (no `data:` prefix), in a format both Claude and Gemini accept. */
export const aiImage = z.object({
  mediaType: z.enum(['image/jpeg', 'image/png', 'image/webp']),
  data: z
    .string()
    .regex(/^[A-Za-z0-9+/]+={0,2}$/, { message: 'Not base64' })
    .refine((data) => Math.floor((data.length * 3) / 4) <= AI_MAX_IMAGE_BYTES, {
      message: 'Image too large',
    }),
})
export type AiImage = z.infer<typeof aiImage>

/** A prompt and its photos, sent to the AI provider the server is set up with. */
export const aiAskInput = z.object({
  prompt: z.string().trim().min(1).max(8000),
  images: z.array(aiImage).max(AI_MAX_IMAGES).default([]),
})
export type AiAskInput = z.infer<typeof aiAskInput>

/** The provider's answer, as text. */
export const aiAskOutput = z.object({ text: z.string() })
export type AiAskOutput = z.infer<typeof aiAskOutput>
