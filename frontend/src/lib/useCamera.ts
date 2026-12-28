import { useEffect, useRef, useState, type RefObject } from 'react'

export type CameraError = 'denied' | 'unavailable'

/**
 * The back camera, shown in the `<video>` given the returned `video` ref: on when the component
 * mounts, off when it unmounts. `ready` once it plays; `error` if there is no camera or it's blocked.
 */
export function useCamera(): { video: RefObject<HTMLVideoElement | null>; ready: boolean; error: CameraError | null } {
  const video = useRef<HTMLVideoElement>(null)
  const [ready, setReady] = useState(false)
  const [error, setError] = useState<CameraError | null>(null)

  useEffect(() => {
    const element = video.current!
    let stream: MediaStream | undefined
    let stopped = false

    ;(async () => {
      try {
        const media = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } })
        if (stopped) {
          // Unmounted while the permission prompt was open.
          media.getTracks().forEach((track) => track.stop())
          return
        }
        stream = media
        element.srcObject = media
        await element.play()
        if (!stopped) setReady(true)
      } catch (error) {
        if (stopped) return
        console.warn('[camera] no camera', error)
        setError(error instanceof DOMException && error.name === 'NotAllowedError' ? 'denied' : 'unavailable')
      }
    })()

    return () => {
      stopped = true
      stream?.getTracks().forEach((track) => track.stop()) // Turns the camera off.
    }
  }, [])

  return { video, ready, error }
}
