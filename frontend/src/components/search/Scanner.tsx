import { useEffect, useRef, useState } from 'react'
import { BarcodeDetector } from 'barcode-detector/ponyfill'
import { useTranslation } from 'react-i18next'

const DETECT_EVERY_MS = 250

type ScannerProps = {
  /** Called once per barcode: again only after it has left the camera's view. */
  onCode: (code: string) => void
  /** Keeps the camera on but stops reading barcodes. */
  paused?: boolean
}

/** The camera with an aiming frame. Turns the camera on when mounted, off when unmounted. */
export function Scanner({ onCode, paused = false }: ScannerProps) {
  const { t } = useTranslation()
  const video = useRef<HTMLVideoElement>(null)
  const [cameraError, setCameraError] = useState<'denied' | 'unavailable' | null>(null)

  // Read from the detection loop, so that new props don't restart the camera.
  const onCodeRef = useRef(onCode)
  const pausedRef = useRef(paused)
  useEffect(() => {
    onCodeRef.current = onCode
    pausedRef.current = paused
  })

  useEffect(() => {
    const element = video.current!
    const detector = new BarcodeDetector({ formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e'] })
    let stream: MediaStream | undefined
    let timer: number | undefined
    let stopped = false
    let detecting = false
    let lastCode: string | undefined

    async function detect() {
      // Slow phones: never run two detections at once.
      if (detecting || pausedRef.current || element.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) return
      detecting = true
      try {
        const [hit] = await detector.detect(element)
        if (!hit) lastCode = undefined // Gone from view: it can be reported again.
        else if (hit.rawValue !== lastCode && !stopped && !pausedRef.current) {
          lastCode = hit.rawValue
          onCodeRef.current(hit.rawValue)
        }
      } catch (error) {
        console.warn('[scanner] detection failed', error)
      } finally {
        detecting = false
      }
    }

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
      } catch (error) {
        if (stopped) return
        console.warn('[scanner] no camera', error)
        setCameraError(error instanceof DOMException && error.name === 'NotAllowedError' ? 'denied' : 'unavailable')
        return
      }
      if (!stopped) timer = window.setInterval(detect, DETECT_EVERY_MS)
    })()

    return () => {
      stopped = true
      clearInterval(timer)
      stream?.getTracks().forEach((track) => track.stop()) // Turns the camera off.
    }
  }, [])

  if (cameraError) {
    return (
      <p role="alert" className="text-center text-sm text-ink-2">
        {t(cameraError === 'denied' ? 'search.scan.cameraDenied' : 'search.scan.cameraUnavailable')}
      </p>
    )
  }

  return (
    <div className="relative w-full overflow-hidden rounded-3xl bg-black">
      <video ref={video} playsInline muted aria-label={t('search.scan.camera')} className="block max-h-[35svh] w-full object-cover" />
      {/* Aiming frame: its huge shadow dims everything around it, clipped by the parent. */}
      <div
        aria-hidden
        className="pointer-events-none absolute top-1/2 left-1/2 aspect-2/1 w-4/5 -translate-1/2 rounded-2xl border-2 border-white shadow-[0_0_0_100vmax_rgb(0_0_0/0.5)]"
      />
    </div>
  )
}
