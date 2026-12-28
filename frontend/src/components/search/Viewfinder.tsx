import { useEffect } from 'react'
import { Camera, Expand, Images, Shrink } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useCamera } from '../../lib/useCamera'
import { CircleButton } from '../Buttons'

/** Buttons over the camera: light on a dark glass, readable on any picture. */
export const overlayButton = 'bg-black/50 text-white backdrop-blur-sm data-[hovered]:bg-black/70'
/** The shutter, in the middle under the camera's picture. */
export const shutterButton = 'border-4 border-white/80 bg-white/20 text-white backdrop-blur-sm data-[hovered]:bg-white/30'

/** The camera's height in the search sheet, for every tab that shows one. */
export const CAMERA_HEIGHT = 'h-[42svh]'

type ViewfinderProps = {
  /** A photo to show over the camera, e.g. the one just taken. */
  still?: string | null
  /** The video once it plays, to take photos from; null before and after. */
  onVideo: (video: HTMLVideoElement | null) => void
  /** Full screen: fills its parent instead of part of the screen. */
  full?: boolean
  /** Why there is no camera, for this tab. Defaults to the AI tab's, which points to the gallery. */
  messages?: { denied: string; unavailable: string }
}

/** The live camera, on while mounted. If there is none, says why: the gallery still works. */
export default function Viewfinder({ still = null, onVideo, full = false, messages }: ViewfinderProps) {
  const { t } = useTranslation()
  const { video, ready, error } = useCamera()

  useEffect(() => {
    onVideo(ready ? video.current : null)
    return () => onVideo(null)
  }, [ready, onVideo, video])

  const height = full ? 'h-full' : CAMERA_HEIGHT

  return (
    <>
      <video
        ref={video}
        playsInline
        muted
        aria-label={t('search.ai.camera')}
        className={`block ${height} w-full object-cover ${error ? 'hidden' : ''}`}
      />
      {error && (
        <p role="alert" className={`flex ${height} items-center justify-center px-6 text-center text-sm text-white/80`}>
          {error === 'denied' ? (messages?.denied ?? t('search.ai.cameraDenied')) : (messages?.unavailable ?? t('search.ai.cameraUnavailable'))}
        </p>
      )}
      {still && <img src={still} alt={t('search.ai.photo', { n: 1 })} className="absolute inset-0 size-full object-cover" />}
    </>
  )
}

type CameraControlsProps = {
  /** The camera's full screen (useFullscreen). */
  full: boolean
  enter: () => void
  exit: () => void
  /** The playing video, to take the photo from; null while there is none. */
  video: HTMLVideoElement | null
  canShoot: boolean
  shutterLabel: string
  onShoot: (video: HTMLVideoElement) => void
  onGallery: () => void
}

/**
 * The buttons over the camera: full screen on the left, the shutter in the middle, the gallery
 * on the right. Taking a photo or opening the gallery leaves full screen.
 */
export function CameraControls({ full, enter, exit, video, canShoot, shutterLabel, onShoot, onGallery }: CameraControlsProps) {
  const { t } = useTranslation()
  return (
    <div
      className={`absolute inset-x-0 flex items-center justify-center ${full ? 'bottom-[max(1.5rem,env(safe-area-inset-bottom))]' : 'bottom-3'}`}
    >
      <CircleButton
        icon={full ? Shrink : Expand}
        label={t(full ? 'search.ai.exitFullscreen' : 'search.ai.fullscreen')}
        variant="ghost"
        onPress={full ? exit : enter}
        className={`absolute left-4 ${overlayButton}`}
      />
      <CircleButton
        icon={Camera}
        size="lg"
        label={shutterLabel}
        isDisabled={!canShoot || video === null}
        onPress={() => {
          if (!video) return
          onShoot(video) // Reads the frame at once, before leaving full screen.
          exit()
        }}
        className={shutterButton}
      />
      <CircleButton
        icon={Images}
        label={t('search.ai.gallery')}
        variant="ghost"
        isDisabled={!canShoot}
        onPress={() => {
          exit()
          onGallery()
        }}
        className={`absolute right-4 ${overlayButton}`}
      />
    </div>
  )
}

/** The line under the camera: what is happening, or what went wrong. Hidden when empty. */
export function StatusLine({ text }: { text: string }) {
  return (
    <p role="status" className="text-center text-sm text-ink-2 empty:hidden">
      {text}
    </p>
  )
}
