import { X } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import type { Photo } from '../../lib/photos'
import { CircleButton } from '../Buttons'

/** Thumbnails of the photos taken. With `onRemove`, each has a remove button. */
export default function PhotoThumbnails({ photos, onRemove }: { photos: Photo[]; onRemove?: (id: string) => void }) {
  const { t } = useTranslation()
  if (photos.length === 0) return null
  return (
    <ul aria-label={t('search.ai.photos')} className="flex w-full flex-wrap justify-center gap-2">
      {photos.map((photo, index) => (
        <li key={photo.id} className="relative">
          <img
            src={photo.url}
            alt={t('search.ai.photo', { n: index + 1 })}
            className="size-16 rounded-xl border border-line object-cover"
          />
          {onRemove && (
            <CircleButton
              icon={X}
              size="sm"
              label={t('search.ai.removePhoto', { n: index + 1 })}
              onPress={() => onRemove(photo.id)}
              className="absolute -top-2 -right-2"
            />
          )}
        </li>
      ))}
    </ul>
  )
}
