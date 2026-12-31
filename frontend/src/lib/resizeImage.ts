import type { AiImage } from '@scale/shared'

/**
 * The box a photo is fitted into, turned for a portrait one: 1024 × 768 is about 1050 image tokens
 * for Claude (width × height / 750), enough to read a meal or a label.
 */
const MAX_LONG_SIDE = 1024
const MAX_SHORT_SIDE = 768
const JPEG_QUALITY = 0.8

/** A photo made smaller for upload: `image` to send, `blob` to show as a thumbnail. */
export type ResizedImage = { image: AiImage; blob: Blob }

/** The photo couldn't be decoded (a HEIC photo outside Safari, a broken file…). */
export class UnreadableImageError extends Error {
  override name = 'UnreadableImageError'
}

function toBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new UnreadableImageError('toBlob gave nothing'))), 'image/jpeg', JPEG_QUALITY),
  )
}

function toBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    // "data:image/jpeg;base64,…": only what follows the comma.
    reader.onload = () => resolve(String(reader.result).split(',', 2)[1] ?? '')
    reader.onerror = () => reject(reader.error ?? new Error('Could not read the photo'))
    reader.readAsDataURL(blob)
  })
}

/**
 * A photo from the gallery, or the camera's current frame, as a JPEG within 1024 × 768 (or 768 × 1024), in the
 * browser: a phone photo goes from several MB to a few hundred KB before it's uploaded. Turned
 * the way the camera held it (EXIF orientation). Throws UnreadableImageError if it can't be decoded.
 */
export async function resizeImage(source: Blob | HTMLVideoElement): Promise<ResizedImage> {
  let bitmap: ImageBitmap
  try {
    bitmap = await createImageBitmap(source, { imageOrientation: 'from-image' })
  } catch (error) {
    throw new UnreadableImageError('Could not decode the photo', { cause: error })
  }
  try {
    const long = Math.max(bitmap.width, bitmap.height)
    const short = Math.min(bitmap.width, bitmap.height)
    const scale = Math.min(1, MAX_LONG_SIDE / long, MAX_SHORT_SIDE / short)
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(bitmap.width * scale))
    canvas.height = Math.max(1, Math.round(bitmap.height * scale))
    const context = canvas.getContext('2d')
    if (!context) throw new UnreadableImageError('No 2D canvas')
    // JPEG has no transparency: a transparent PNG would turn black.
    context.fillStyle = '#fff'
    context.fillRect(0, 0, canvas.width, canvas.height)
    context.imageSmoothingQuality = 'high'
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    const blob = await toBlob(canvas)
    return { image: { mediaType: 'image/jpeg', data: await toBase64(blob) }, blob }
  } finally {
    bitmap.close()
  }
}
