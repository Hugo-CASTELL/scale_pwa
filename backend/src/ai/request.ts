import type { AiImage } from '@scale/shared'

/** One request for a JSON answer: the same for every provider. */
export type JsonRequest = {
  system: string
  /** Shown to the model after the photos. */
  text: string
  images: AiImage[]
  /** JSON Schema the answer must follow. */
  schema: object
}
