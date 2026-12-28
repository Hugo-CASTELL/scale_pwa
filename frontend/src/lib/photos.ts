import { useEffect, useRef, type ChangeEvent } from 'react'
import type { AiImage } from '@scale/shared'
import { resizeImage } from './resizeImage'

/** A photo ready to send to the AI, and its thumbnail (an object URL, revoked when the photo goes). */
export type Photo = { id: string; image: AiImage; url: string }

/**
 * Camera frames or gallery files, resized for upload (resizeImage), with their thumbnails.
 * Throws UnreadableImageError if one can't be decoded.
 */
export function preparePhotos(sources: (Blob | HTMLVideoElement)[]): Promise<Photo[]> {
  return Promise.all(
    sources.map(async (source) => {
      const { image, blob } = await resizeImage(source)
      return { id: crypto.randomUUID(), image, url: URL.createObjectURL(blob) }
    }),
  )
}

/** Revokes the thumbnails' URLs once their photos are gone, and all of them on unmount. */
export function usePhotoUrls(photos: Photo[]): void {
  const urls = useRef(new Set<string>())
  useEffect(() => {
    const live = new Set(photos.map(({ url }) => url))
    for (const url of urls.current) if (!live.has(url)) URL.revokeObjectURL(url)
    urls.current = live
  }, [photos])
  useEffect(
    () => () => {
      for (const url of urls.current) URL.revokeObjectURL(url)
    },
    [],
  )
}

/** The files chosen in a file input, which is cleared so choosing the same photo again still fires `change`. */
export function filesFrom(e: ChangeEvent<HTMLInputElement>): File[] {
  const files = [...(e.target.files ?? [])]
  e.target.value = ''
  return files
}
